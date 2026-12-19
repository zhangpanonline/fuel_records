"""网格套利业务逻辑：网格点/统计查询、交易循环 CRUD、手续费与收益计算。"""

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from domain_okxgrid.calc import CycleMetrics, compute_metrics, dec, ensure_utc
from domain_okxgrid.constants import (
    GRID_POINTS,
    GRID_POINT_SET,
    INITIAL_INVEST_AMOUNT,
    grid_config_dict,
)
from domain_okxgrid.model import PointState, TradeCycle
from domain_okxgrid.schema import CycleCreate, CycleSell, CycleUpdate


class OkxGridDomainError(Exception):
    """网格套利领域异常基类。"""


class OkxGridNotFound(OkxGridDomainError):
    """记录不存在或不属于当前用户。"""


class OkxGridConflict(OkxGridDomainError):
    """业务冲突：重复持仓、字段不合法、时间早于买入等。"""


# ── 序列化与派生指标 ─────────────────────────────────────────────


def metrics_for(cycle: TradeCycle) -> CycleMetrics:
    return compute_metrics(
        invest_amount=dec(cycle.invest_amount),
        buy_fill_price=dec(cycle.buy_fill_price),
        buy_fee_type=cycle.buy_fee_type,
        buy_time=ensure_utc(cycle.buy_time),
        sell_fill_price=dec(cycle.sell_fill_price) if cycle.sell_fill_price is not None else None,
        sell_fee_type=cycle.sell_fee_type,
        sell_time=ensure_utc(cycle.sell_time) if cycle.sell_time is not None else None,
        sell_amount=dec(cycle.sell_amount) if cycle.sell_amount is not None else None,
    )


def _round(value: Decimal | None, digits: int = 8) -> float | None:
    if value is None:
        return None
    return round(float(value), digits)


def serialize_cycle(cycle: TradeCycle) -> dict[str, object]:
    m = metrics_for(cycle)
    return {
        "id": cycle.id,
        "grid_price": round(float(cycle.grid_price), 4),
        "invest_amount": round(float(cycle.invest_amount), 8),
        "buy_time": ensure_utc(cycle.buy_time),
        "buy_fill_price": round(float(cycle.buy_fill_price), 8),
        "buy_fee_type": cycle.buy_fee_type,
        "sell_time": ensure_utc(cycle.sell_time) if cycle.sell_time is not None else None,
        "sell_fill_price": _round(cycle.sell_fill_price),
        "sell_amount": _round(cycle.sell_amount),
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


async def _load_cycle(session: AsyncSession, user_id: int, cycle_id: int) -> TradeCycle:
    cycle = await session.get(TradeCycle, cycle_id)
    if cycle is None or cycle.user_id != user_id:
        raise OkxGridNotFound("交易记录不存在")
    return cycle


async def _ensure_point_idle(
    session: AsyncSession,
    user_id: int,
    grid_price: Decimal,
    exclude_id: int | None = None,
) -> None:
    """同一挂单点同时只能有一笔持仓中的记录（重复交易防护）。"""
    stmt = select(TradeCycle.id).where(
        TradeCycle.user_id == user_id,
        TradeCycle.grid_price == grid_price,
        TradeCycle.sell_time.is_(None),
    )
    if exclude_id is not None:
        stmt = stmt.where(TradeCycle.id != exclude_id)
    existing = (await session.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        raise OkxGridConflict(
            "该网格点已有一笔持仓中的记录，请先记录卖出，或编辑/删除原记录"
        )


# ── 查询 ────────────────────────────────────────────────────────


async def _get_point_state(
    session: AsyncSession, user_id: int, grid_price: Decimal
) -> PointState | None:
    stmt = select(PointState).where(
        PointState.user_id == user_id,
        PointState.grid_price == grid_price,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def _mark_point_inactive(session: AsyncSession, user_id: int, grid_price: Decimal) -> None:
    """录入买入/卖出后该点进入中断状态，等待人工挂好下一笔委托后再点绿灯恢复。"""
    state = await _get_point_state(session, user_id, grid_price)
    if state is None:
        session.add(PointState(user_id=user_id, grid_price=grid_price, is_active=False))
    else:
        state.is_active = False
    await session.flush()


async def set_point_active(
    session: AsyncSession, user_id: int, grid_price: float, is_active: bool
) -> bool:
    """人工标记某网格点是否进行中（有挂单在途）。"""
    point = Decimal(str(grid_price))
    if point not in GRID_POINT_SET:
        raise OkxGridConflict("挂单点价格必须是 1200U–3000U 区间内每 50U 的网格点")
    state = await _get_point_state(session, user_id, point)
    if state is None:
        session.add(PointState(user_id=user_id, grid_price=point, is_active=is_active))
    else:
        state.is_active = is_active
    await session.flush()
    return is_active


async def get_grid(session: AsyncSession, user_id: int) -> dict[str, object]:
    """37 个网格点的持仓状态、循环次数、下次投入金额与该点累计收益。"""
    cycles = (
        await session.execute(select(TradeCycle).where(TradeCycle.user_id == user_id))
    ).scalars().all()
    states = (
        await session.execute(select(PointState).where(PointState.user_id == user_id))
    ).scalars().all()
    active_by_price = {dec(state.grid_price): state.is_active for state in states}
    points: list[dict[str, object]] = []

    for point in GRID_POINTS:
        cycles_at = [c for c in cycles if dec(c.grid_price) == point]
        open_cycles = [c for c in cycles_at if c.sell_time is None]
        closed = [c for c in cycles_at if c.sell_time is not None]
        closed.sort(key=lambda c: (ensure_utc(c.sell_time), c.id))  # type: ignore[arg-type]

        holding = open_cycles[-1] if open_cycles else None
        total_profit = Decimal("0")
        for c in closed:
            metrics = metrics_for(c)
            if metrics.profit is not None:
                total_profit += metrics.profit

        if holding is not None:
            point_status = "holding"
            next_invest = dec(holding.invest_amount)
        else:
            point_status = "idle"
            if closed:
                last_metrics = metrics_for(closed[-1])
                next_invest = (
                    last_metrics.sell_net
                    if last_metrics.sell_net is not None
                    else INITIAL_INVEST_AMOUNT
                )
            else:
                next_invest = INITIAL_INVEST_AMOUNT

        # 没有人工状态记录时默认未挂单（红色中断）；人工标记挂单中后才变绿并参与触发提醒
        is_active = active_by_price.get(point, False)

        points.append(
            {
                "price": float(point),
                "status": point_status,
                "is_active": is_active,
                "cycle_count": len(closed),
                "next_invest_amount": round(float(next_invest), 8),
                "total_profit": round(float(total_profit), 8),
                "holding_cycle": serialize_cycle(holding) if holding is not None else None,
            }
        )

    return {"config": grid_config_dict(), "points": points}


async def get_stats(session: AsyncSession, user_id: int) -> dict[str, object]:
    """统计面板总览：累计总收益、总交易次数、总循环次数、持仓、手续费等。"""
    cycles = (
        await session.execute(select(TradeCycle).where(TradeCycle.user_id == user_id))
    ).scalars().all()

    total_profit = Decimal("0")
    total_fees = Decimal("0")
    closed_invest = Decimal("0")
    holding_invest = Decimal("0")
    closed_count = 0
    holding_count = 0
    active_points: set[Decimal] = set()

    for cycle in cycles:
        m = metrics_for(cycle)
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


async def list_cycles(
    session: AsyncSession,
    user_id: int,
    *,
    status: str | None = None,
    grid_price: float | None = None,
) -> list[TradeCycle]:
    stmt = select(TradeCycle).where(TradeCycle.user_id == user_id)
    if status == "holding":
        stmt = stmt.where(TradeCycle.sell_time.is_(None))
    elif status == "closed":
        stmt = stmt.where(TradeCycle.sell_time.is_not(None))
    if grid_price is not None:
        stmt = stmt.where(TradeCycle.grid_price == Decimal(str(grid_price)))
    stmt = stmt.order_by(TradeCycle.buy_time.desc(), TradeCycle.id.desc())
    return list((await session.execute(stmt)).scalars().all())


async def get_cycle(session: AsyncSession, user_id: int, cycle_id: int) -> TradeCycle:
    return await _load_cycle(session, user_id, cycle_id)


# ── 写入 ────────────────────────────────────────────────────────


async def create_cycle(
    session: AsyncSession, user_id: int, payload: CycleCreate
) -> TradeCycle:
    if payload.sell_time is None:
        await _ensure_point_idle(session, user_id, payload.grid_price)

    cycle = TradeCycle(
        user_id=user_id,
        grid_price=payload.grid_price,
        invest_amount=payload.invest_amount,
        buy_time=payload.buy_time,
        buy_fill_price=payload.buy_fill_price,
        buy_fee_type=payload.buy_fee_type,
        sell_time=payload.sell_time,
        sell_fill_price=payload.sell_fill_price,
        sell_amount=payload.sell_amount,
        sell_fee_type=payload.sell_fee_type,
        note=payload.note,
    )
    session.add(cycle)
    await session.flush()
    await session.refresh(cycle)
    await _mark_point_inactive(session, user_id, payload.grid_price)
    return cycle


async def sell_cycle(
    session: AsyncSession, user_id: int, cycle_id: int, payload: CycleSell
) -> TradeCycle:
    cycle = await _load_cycle(session, user_id, cycle_id)
    if cycle.sell_time is not None:
        raise OkxGridConflict("该记录已记录卖出，如需修改请使用编辑")
    if payload.sell_time < ensure_utc(cycle.buy_time):
        raise OkxGridConflict("卖出时间不能早于买入时间")

    cycle.sell_time = payload.sell_time
    cycle.sell_fill_price = payload.sell_fill_price
    cycle.sell_amount = payload.sell_amount
    cycle.sell_fee_type = payload.sell_fee_type
    await session.flush()
    await session.refresh(cycle)
    await _mark_point_inactive(session, user_id, dec(cycle.grid_price))
    return cycle


async def update_cycle(
    session: AsyncSession, user_id: int, cycle_id: int, payload: CycleUpdate
) -> TradeCycle:
    cycle = await _load_cycle(session, user_id, cycle_id)

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(cycle, field, value)

    # 卖出字段必须成对出现；卖出时间与金额都空 = 持仓中
    if cycle.sell_time is None and cycle.sell_fill_price is None and cycle.sell_amount is None:
        cycle.sell_fee_type = None
    elif cycle.sell_time is None or (cycle.sell_fill_price is None and cycle.sell_amount is None):
        raise OkxGridConflict("卖出时间与卖出金额必须同时填写或同时留空")
    else:
        if cycle.sell_fee_type is None:
            cycle.sell_fee_type = "maker"
        if ensure_utc(cycle.sell_time) < ensure_utc(cycle.buy_time):
            raise OkxGridConflict("卖出时间不能早于买入时间")

    if cycle.sell_time is None:
        await _ensure_point_idle(session, user_id, dec(cycle.grid_price), exclude_id=cycle.id)

    await session.flush()
    await session.refresh(cycle)
    return cycle


async def delete_cycle(session: AsyncSession, user_id: int, cycle_id: int) -> None:
    cycle = await _load_cycle(session, user_id, cycle_id)
    await session.delete(cycle)
    await session.flush()
