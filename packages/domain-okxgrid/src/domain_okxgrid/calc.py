"""手续费与净收益计算：金额全部用 Decimal 计算，避免浮点误差。

计算口径（与 OKX 现货手续费行为一致）：
- 买入：投入金额 I，买入手续费率 rb，实际买到的 ETH 数量 = I × (1 − rb) ÷ 买入成交价 Pb
- 卖出：卖出成交额 = 数量 × 卖出成交价 Ps，卖出手续费 = 成交额 × rs，净回款 = 成交额 × (1 − rs)
- 净收益 profit = 净回款 − 投入金额 I
- 收益率 profit_rate = profit ÷ I
- 净盈利 10% 对应的目标卖出价：
    Ps = Pb × (1 + 10%) ÷ [(1 − rb) × (1 − rs)]
"""

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

from domain_okxgrid.constants import FEE_RATES, TAKE_PROFIT_RATE

ONE = Decimal("1")
# 用于“达标”判定的极小容差：目标价由除法算出，Decimal 有限精度可能差 1e-27 量级
TARGET_EPS = Decimal("1e-9")


def ensure_utc(value: datetime) -> datetime:
    """统一成 UTC 时区时间：数据库读出的 naive 时间按 UTC 处理。"""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def dec(value: Decimal | float | int | str) -> Decimal:
    """把数据库/输入值统一转成 Decimal（float 先转 str 再转，避免二进制尾差）。"""
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def target_sell_price(
    buy_fill_price: Decimal,
    buy_fee_type: str,
    sell_fee_type: str,
) -> Decimal:
    """扣除买入、卖出手续费后净盈利 10% 所需的最低卖出价。"""
    buy_fee = FEE_RATES[buy_fee_type]
    sell_fee = FEE_RATES[sell_fee_type]
    return (buy_fill_price * (ONE + TAKE_PROFIT_RATE)) / ((ONE - buy_fee) * (ONE - sell_fee))


@dataclass(frozen=True)
class CycleMetrics:
    """一笔网格循环的全部派生指标。"""

    status: str  # holding（持仓中）| closed（已卖出）
    buy_fee_rate: Decimal
    buy_fee: Decimal
    buy_qty: Decimal
    sell_fee_rate: Decimal | None
    sell_gross: Decimal | None
    sell_fee: Decimal | None
    sell_net: Decimal | None
    profit: Decimal | None
    profit_rate: Decimal | None
    meets_target: bool | None
    target_sell_price_maker: Decimal
    target_sell_price_taker: Decimal
    target_sell_price: Decimal
    cycle_duration_seconds: float | None


def compute_metrics(
    *,
    invest_amount: Decimal,
    buy_fill_price: Decimal,
    buy_fee_type: str,
    buy_time: datetime,
    sell_fill_price: Decimal | None,
    sell_fee_type: str | None,
    sell_time: datetime | None,
    sell_amount: Decimal | None = None,
) -> CycleMetrics:
    """根据记录原始字段计算收益、10% 目标价与达标校验。

    新流程使用实际到手金额（sell_amount）：不计手续费，净收益 = 卖出金额 - 买入金额。
    历史记录未填 sell_amount 时保留原手续费/成交价口径。
    """
    buy_rate = FEE_RATES[buy_fee_type]
    buy_fee = invest_amount * buy_rate
    buy_qty = (invest_amount - buy_fee) / buy_fill_price

    target_maker = target_sell_price(buy_fill_price, buy_fee_type, "maker")
    target_taker = target_sell_price(buy_fill_price, buy_fee_type, "taker")

    if sell_amount is not None and sell_time is not None:
        profit = sell_amount - invest_amount
        profit_rate = profit / invest_amount if invest_amount > 0 else Decimal("0")
        duration = (ensure_utc(sell_time) - ensure_utc(buy_time)).total_seconds()
        return CycleMetrics(
            status="closed",
            buy_fee_rate=Decimal("0"),
            buy_fee=Decimal("0"),
            buy_qty=invest_amount / buy_fill_price if buy_fill_price > 0 else Decimal("0"),
            sell_fee_rate=Decimal("0"),
            sell_gross=sell_amount,
            sell_fee=Decimal("0"),
            sell_net=sell_amount,
            profit=profit,
            profit_rate=profit_rate,
            meets_target=profit_rate >= (TAKE_PROFIT_RATE - TARGET_EPS),
            target_sell_price_maker=target_maker,
            target_sell_price_taker=target_taker,
            target_sell_price=target_maker,
            cycle_duration_seconds=duration,
        )

    is_closed = sell_time is not None and sell_fill_price is not None
    if not is_closed:
        return CycleMetrics(
            status="holding",
            buy_fee_rate=buy_rate,
            buy_fee=buy_fee,
            buy_qty=buy_qty,
            sell_fee_rate=None,
            sell_gross=None,
            sell_fee=None,
            sell_net=None,
            profit=None,
            profit_rate=None,
            meets_target=None,
            target_sell_price_maker=target_maker,
            target_sell_price_taker=target_taker,
            target_sell_price=target_maker,
            cycle_duration_seconds=None,
        )

    effective_sell_fee_type = sell_fee_type or "maker"
    sell_rate = FEE_RATES[effective_sell_fee_type]
    sell_gross = buy_qty * sell_fill_price
    sell_fee = sell_gross * sell_rate
    sell_net = sell_gross - sell_fee
    profit = sell_net - invest_amount
    profit_rate = profit / invest_amount
    meets_target = profit_rate >= (TAKE_PROFIT_RATE - TARGET_EPS)
    duration = (ensure_utc(sell_time) - ensure_utc(buy_time)).total_seconds()

    return CycleMetrics(
        status="closed",
        buy_fee_rate=buy_rate,
        buy_fee=buy_fee,
        buy_qty=buy_qty,
        sell_fee_rate=sell_rate,
        sell_gross=sell_gross,
        sell_fee=sell_fee,
        sell_net=sell_net,
        profit=profit,
        profit_rate=profit_rate,
        meets_target=meets_target,
        target_sell_price_maker=target_maker,
        target_sell_price_taker=target_taker,
        target_sell_price=target_sell_price(buy_fill_price, buy_fee_type, effective_sell_fee_type),
        cycle_duration_seconds=duration,
    )
