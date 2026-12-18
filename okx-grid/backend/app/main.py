"""FastAPI 应用：网格挂单点状态、交易循环 CRUD、统计面板接口。"""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.calc import CycleMetrics, compute_metrics, dec, ensure_utc
from app.config import GRID_POINTS, INITIAL_INVEST_AMOUNT, grid_config_dict, settings
from app.models import Base, TradeCycle, utcnow
from app.schemas import CycleCreate, CycleSell, CycleUpdate


def _create_engine(database_url: str) -> AsyncEngine:
    connect_args: dict[str, object] = {}
    if database_url.startswith("postgresql"):
        # Supabase 的 transaction pooling（6543 端口）不支持 prepared statement 缓存
        connect_args["statement_cache_size"] = 0
    return create_async_engine(database_url, connect_args=connect_args, echo=False)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """启动时建表、关闭时释放连接池（本地 SQLite 与 Supabase Postgres 通用）。"""
    engine = _create_engine(app.state.database_url)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    app.state.engine = engine
    app.state.session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )
    try:
        yield
    finally:
        await engine.dispose()


async def get_session(request: Request) -> AsyncGenerator[AsyncSession, None]:
    """每个请求一个独立 AsyncSession。"""
    factory: async_sessionmaker[AsyncSession] = request.app.state.session_factory
    async with factory() as session:
        yield session


# ── 序列化与派生指标 ─────────────────────────────────────────────


def _metrics_for(cycle: TradeCycle) -> CycleMetrics:
    return compute_metrics(
        invest_amount=dec(cycle.invest_amount),
        buy_fill_price=dec(cycle.buy_fill_price),
        buy_fee_type=cycle.buy_fee_type,
        buy_time=ensure_utc(cycle.buy_time),
        sell_fill_price=dec(cycle.sell_fill_price) if cycle.sell_fill_price is not None else None,
        sell_fee_type=cycle.sell_fee_type,
        sell_time=ensure_utc(cycle.sell_time) if cycle.sell_time is not None else None,
    )


def _round(value: Decimal | None, digits: int = 8) -> float | None:
    if value is None:
        return None
    return round(float(value), digits)


def _serialize_cycle(cycle: TradeCycle) -> dict[str, object]:
    m = _metrics_for(cycle)
    return {
        "id": cycle.id,
        "grid_price": round(float(cycle.grid_price), 4),
        "invest_amount": round(float(cycle.invest_amount), 8),
        "buy_time": ensure_utc(cycle.buy_time),
        "buy_fill_price": round(float(cycle.buy_fill_price), 8),
        "buy_fee_type": cycle.buy_fee_type,
        "sell_time": ensure_utc(cycle.sell_time) if cycle.sell_time is not None else None,
        "sell_fill_price": _round(cycle.sell_fill_price),
        "sell_fee_type": cycle.sell_fee_type,
        "note": cycle.note,
        "status": m.status,
        "buy_fee_rate": float(m.buy_fee_rate),
        "buy_fee": _round(m.buy_fee),
        "buy_qty": _round(m.buy_qty),
        "sell_fee_rate": float(m.sell_fee_rate) if m.sell_fee_rate is not None else None,
        "sell_gross": _round(m.sell_gross),
        "sell_fee": _round(m.sell_fee),
        "sell_net": _round(m.sell_net),
        "profit": _round(m.profit),
        "profit_rate": round(float(m.profit_rate), 8) if m.profit_rate is not None else None,
        "meets_target": m.meets_target,
        "target_sell_price": round(float(m.target_sell_price), 6),
        "target_sell_price_maker": round(float(m.target_sell_price_maker), 6),
        "target_sell_price_taker": round(float(m.target_sell_price_taker), 6),
        "cycle_duration_seconds": (
            round(m.cycle_duration_seconds, 3) if m.cycle_duration_seconds is not None else None
        ),
        "created_at": ensure_utc(cycle.created_at),
        "updated_at": ensure_utc(cycle.updated_at),
    }


async def _ensure_point_idle(
    session: AsyncSession, grid_price: Decimal, exclude_id: int | None = None
) -> None:
    """同一挂单点同时只能有一笔持仓中的记录（重复交易防护）。"""
    stmt = select(TradeCycle.id).where(
        TradeCycle.grid_price == grid_price, TradeCycle.sell_time.is_(None)
    )
    if exclude_id is not None:
        stmt = stmt.where(TradeCycle.id != exclude_id)
    existing = (await session.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail="该网格点已有一笔持仓中的记录，请先记录卖出，或编辑/删除原记录",
        )


# ── 路由 ────────────────────────────────────────────────────────

router = APIRouter(prefix="/api")


@router.get("/config")
async def get_config() -> dict[str, object]:
    return grid_config_dict()


@router.get("/grid")
async def get_grid(session: AsyncSession = Depends(get_session)) -> dict[str, object]:
    """37 个网格点的持仓状态、循环次数、下次投入金额与该点累计收益。"""
    cycles = (await session.execute(select(TradeCycle))).scalars().all()
    points: list[dict[str, object]] = []

    for point in GRID_POINTS:
        cycles_at = [c for c in cycles if dec(c.grid_price) == point]
        open_cycles = [c for c in cycles_at if c.sell_time is None]
        closed = [c for c in cycles_at if c.sell_time is not None]
        closed.sort(key=lambda c: (ensure_utc(c.sell_time), c.id))  # type: ignore[arg-type]

        holding = open_cycles[-1] if open_cycles else None
        total_profit = Decimal("0")
        for c in closed:
            metrics = _metrics_for(c)
            if metrics.profit is not None:
                total_profit += metrics.profit

        if holding is not None:
            point_status = "holding"
            next_invest = dec(holding.invest_amount)
        else:
            point_status = "idle"
            if closed:
                last_metrics = _metrics_for(closed[-1])
                next_invest = (
                    last_metrics.sell_net
                    if last_metrics.sell_net is not None
                    else INITIAL_INVEST_AMOUNT
                )
            else:
                next_invest = INITIAL_INVEST_AMOUNT

        points.append(
            {
                "price": float(point),
                "status": point_status,
                "cycle_count": len(closed),
                "next_invest_amount": round(float(next_invest), 8),
                "total_profit": round(float(total_profit), 8),
                "holding_cycle": _serialize_cycle(holding) if holding is not None else None,
            }
        )

    return {"config": grid_config_dict(), "points": points}


@router.get("/stats")
async def get_stats(session: AsyncSession = Depends(get_session)) -> dict[str, object]:
    """统计面板总览：累计总收益、总交易次数、总循环次数、持仓、手续费等。"""
    cycles = (await session.execute(select(TradeCycle))).scalars().all()

    total_profit = Decimal("0")
    total_fees = Decimal("0")
    closed_invest = Decimal("0")
    holding_invest = Decimal("0")
    closed_count = 0
    holding_count = 0
    active_points: set[Decimal] = set()

    for cycle in cycles:
        m = _metrics_for(cycle)
        total_fees += m.buy_fee
        if m.sell_fee is not None:
            total_fees += m.sell_fee
        if m.status == "closed":
            closed_count += 1
            closed_invest += dec(cycle.invest_amount)
            if m.profit is not None:
                total_profit += m.profit
        else:
            holding_count += 1
            holding_invest += dec(cycle.invest_amount)
            active_points.add(dec(cycle.grid_price))

    avg_profit_rate = (total_profit / closed_invest) if closed_invest > 0 else None

    return {
        "total_profit": round(float(total_profit), 8),
        "total_fees": round(float(total_fees), 8),
        "total_buy_count": len(cycles),
        "total_sell_count": closed_count,
        "total_trade_count": len(cycles) + closed_count,
        "total_cycle_count": closed_count,
        "holding_count": holding_count,
        "holding_invest_amount": round(float(holding_invest), 8),
        "closed_invest_amount": round(float(closed_invest), 8),
        "avg_profit_rate": round(float(avg_profit_rate), 8) if avg_profit_rate is not None else None,
        "active_point_count": len(active_points),
        "grid_point_count": len(GRID_POINTS),
    }


@router.get("/cycles")
async def list_cycles(
    status_filter: Literal["holding", "closed"] | None = Query(default=None, alias="status"),
    grid_price: float | None = Query(default=None),
    session: AsyncSession = Depends(get_session),
) -> list[dict[str, object]]:
    stmt = select(TradeCycle)
    if status_filter == "holding":
        stmt = stmt.where(TradeCycle.sell_time.is_(None))
    elif status_filter == "closed":
        stmt = stmt.where(TradeCycle.sell_time.is_not(None))
    if grid_price is not None:
        stmt = stmt.where(TradeCycle.grid_price == Decimal(str(grid_price)))
    stmt = stmt.order_by(TradeCycle.buy_time.desc(), TradeCycle.id.desc())
    cycles = (await session.execute(stmt)).scalars().all()
    return [_serialize_cycle(c) for c in cycles]


@router.get("/cycles/{cycle_id}")
async def get_cycle(cycle_id: int, session: AsyncSession = Depends(get_session)) -> dict[str, object]:
    cycle = await session.get(TradeCycle, cycle_id)
    if cycle is None:
        raise HTTPException(status_code=404, detail="交易记录不存在")
    return _serialize_cycle(cycle)


@router.post("/cycles", status_code=status.HTTP_201_CREATED)
async def create_cycle(
    payload: CycleCreate, session: AsyncSession = Depends(get_session)
) -> dict[str, object]:
    if payload.sell_time is None:
        await _ensure_point_idle(session, payload.grid_price)

    cycle = TradeCycle(
        grid_price=payload.grid_price,
        invest_amount=payload.invest_amount,
        buy_time=payload.buy_time,
        buy_fill_price=payload.buy_fill_price,
        buy_fee_type=payload.buy_fee_type,
        sell_time=payload.sell_time,
        sell_fill_price=payload.sell_fill_price,
        sell_fee_type=payload.sell_fee_type,
        note=payload.note,
    )
    session.add(cycle)
    await session.commit()
    await session.refresh(cycle)
    return _serialize_cycle(cycle)


@router.post("/cycles/{cycle_id}/sell")
async def sell_cycle(
    cycle_id: int, payload: CycleSell, session: AsyncSession = Depends(get_session)
) -> dict[str, object]:
    cycle = await session.get(TradeCycle, cycle_id)
    if cycle is None:
        raise HTTPException(status_code=404, detail="交易记录不存在")
    if cycle.sell_time is not None:
        raise HTTPException(status_code=409, detail="该记录已记录卖出，如需修改请使用编辑")
    if payload.sell_time < ensure_utc(cycle.buy_time):
        raise HTTPException(status_code=422, detail="卖出时间不能早于买入时间")

    cycle.sell_time = payload.sell_time
    cycle.sell_fill_price = payload.sell_fill_price
    cycle.sell_fee_type = payload.sell_fee_type
    cycle.updated_at = utcnow()
    await session.commit()
    await session.refresh(cycle)
    return _serialize_cycle(cycle)


@router.patch("/cycles/{cycle_id}")
async def update_cycle(
    cycle_id: int, payload: CycleUpdate, session: AsyncSession = Depends(get_session)
) -> dict[str, object]:
    cycle = await session.get(TradeCycle, cycle_id)
    if cycle is None:
        raise HTTPException(status_code=404, detail="交易记录不存在")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(cycle, field, value)

    # 卖出字段必须成对出现；两字段都空 = 持仓中
    if cycle.sell_time is None and cycle.sell_fill_price is None:
        cycle.sell_fee_type = None
    elif cycle.sell_time is None or cycle.sell_fill_price is None:
        raise HTTPException(status_code=422, detail="卖出时间与卖出成交价必须同时填写或同时留空")
    else:
        if cycle.sell_fee_type is None:
            cycle.sell_fee_type = "maker"
        if ensure_utc(cycle.sell_time) < ensure_utc(cycle.buy_time):
            raise HTTPException(status_code=422, detail="卖出时间不能早于买入时间")

    if cycle.sell_time is None:
        await _ensure_point_idle(session, dec(cycle.grid_price), exclude_id=cycle.id)

    cycle.updated_at = utcnow()
    await session.commit()
    await session.refresh(cycle)
    return _serialize_cycle(cycle)


@router.delete("/cycles/{cycle_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cycle(cycle_id: int, session: AsyncSession = Depends(get_session)) -> Response:
    cycle = await session.get(TradeCycle, cycle_id)
    if cycle is None:
        raise HTTPException(status_code=404, detail="交易记录不存在")
    await session.delete(cycle)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def create_app(database_url: str | None = None) -> FastAPI:
    application = FastAPI(
        title="OKX ETH 网格套利 · 手动交易记录",
        version="0.1.0",
        lifespan=lifespan,
    )
    application.state.database_url = database_url or settings.database_url
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(router)

    @application.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return application


app = create_app()
