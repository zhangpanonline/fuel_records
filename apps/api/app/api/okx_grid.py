"""网格套利域路由：参数解析、领域异常翻译与响应返回，业务逻辑在 domain_okxgrid。"""

from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db
from app.exception import BusinessException, ConflictException, NotFoundException
from app.model import User
from domain_okxgrid import service as okx_grid_service
from domain_okxgrid.schema import CycleCreate, CycleSell, CycleUpdate, PointActiveUpdate

router = APIRouter(prefix="/api/v1", tags=["网格套利"])

_TICKER_TIMEOUT_SECONDS = 3.0
# 公开行情源：先 Binance 公共行情域名，失败再降级 Gate.io；只在 ETH 页面打开时被每秒调用
_BINANCE_TICKER_URL = "https://data-api.binance.vision/api/v3/ticker/24hr"
_GATE_TICKER_URL = "https://api.gateio.ws/api/v4/spot/tickers"


def _translate_error(exc: okx_grid_service.OkxGridDomainError) -> BusinessException:
    """把领域异常翻译成 api 层业务异常；保持领域层不依赖 FastAPI。"""
    if isinstance(exc, okx_grid_service.OkxGridNotFound):
        return NotFoundException(str(exc))
    return ConflictException(str(exc))


@router.get("/okx-grid/ticker")
async def api_get_ticker() -> dict[str, object]:
    """ETH/USDT 最新价与 24h 涨跌幅代理（公开行情；前端在 ETH 页面打开期间每秒轮询）。"""
    async with httpx.AsyncClient(timeout=_TICKER_TIMEOUT_SECONDS) as client:
        try:
            response = await client.get(_BINANCE_TICKER_URL, params={"symbol": "ETHUSDT"})
            response.raise_for_status()
            data = response.json()
            return {
                "price": float(data["lastPrice"]),
                "change_pct": float(data["priceChangePercent"]),
            }
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            pass

        try:
            response = await client.get(_GATE_TICKER_URL, params={"currency_pair": "ETH_USDT"})
            response.raise_for_status()
            data = response.json()[0]
            return {
                "price": float(data["last"]),
                "change_pct": float(data["change_percentage"]),
            }
        except (httpx.HTTPError, IndexError, KeyError, TypeError, ValueError) as exc:
            raise BusinessException("行情获取失败", original_exception=exc) from exc


@router.patch("/okx-grid/points/{grid_price}/active")
async def api_set_point_active(
    grid_price: float,
    payload: PointActiveUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """人工标记某网格点是否进行中（有挂单在途=绿色）。"""
    try:
        is_active = await okx_grid_service.set_point_active(
            session, current_user.id, grid_price, payload.is_active
        )
    except okx_grid_service.OkxGridDomainError as exc:
        raise _translate_error(exc) from exc
    return {"grid_price": grid_price, "is_active": is_active}


@router.get("/okx-grid/grid")
async def api_get_grid(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """37 个网格点的持仓状态、循环次数、下次投入金额与该点累计收益。"""
    return await okx_grid_service.get_grid(session, user_id=current_user.id)


@router.get("/okx-grid/stats")
async def api_get_stats(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """统计面板总览：累计总收益、总交易次数、总循环次数、持仓、手续费等。"""
    return await okx_grid_service.get_stats(session, user_id=current_user.id)


@router.get("/okx-grid/cycles")
async def api_list_cycles(
    status_filter: Literal["holding", "closed"] | None = Query(default=None, alias="status"),
    grid_price: float | None = Query(default=None),
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, object]]:
    cycles = await okx_grid_service.list_cycles(
        session,
        user_id=current_user.id,
        status=status_filter,
        grid_price=grid_price,
    )
    return [okx_grid_service.serialize_cycle(cycle) for cycle in cycles]


@router.get("/okx-grid/cycles/{cycle_id}")
async def api_get_cycle(
    cycle_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    try:
        cycle = await okx_grid_service.get_cycle(session, current_user.id, cycle_id)
    except okx_grid_service.OkxGridDomainError as exc:
        raise _translate_error(exc) from exc
    return okx_grid_service.serialize_cycle(cycle)


@router.post("/okx-grid/cycles", status_code=status.HTTP_201_CREATED)
async def api_create_cycle(
    payload: CycleCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    try:
        cycle = await okx_grid_service.create_cycle(session, current_user.id, payload)
    except okx_grid_service.OkxGridDomainError as exc:
        raise _translate_error(exc) from exc
    return okx_grid_service.serialize_cycle(cycle)


@router.post("/okx-grid/cycles/{cycle_id}/sell")
async def api_sell_cycle(
    cycle_id: int,
    payload: CycleSell,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    try:
        cycle = await okx_grid_service.sell_cycle(session, current_user.id, cycle_id, payload)
    except okx_grid_service.OkxGridDomainError as exc:
        raise _translate_error(exc) from exc
    return okx_grid_service.serialize_cycle(cycle)


@router.patch("/okx-grid/cycles/{cycle_id}")
async def api_update_cycle(
    cycle_id: int,
    payload: CycleUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    try:
        cycle = await okx_grid_service.update_cycle(session, current_user.id, cycle_id, payload)
    except okx_grid_service.OkxGridDomainError as exc:
        raise _translate_error(exc) from exc
    return okx_grid_service.serialize_cycle(cycle)


@router.delete("/okx-grid/cycles/{cycle_id}", status_code=status.HTTP_204_NO_CONTENT)
async def api_delete_cycle(
    cycle_id: int,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    try:
        await okx_grid_service.delete_cycle(session, current_user.id, cycle_id)
    except okx_grid_service.OkxGridDomainError as exc:
        raise _translate_error(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
