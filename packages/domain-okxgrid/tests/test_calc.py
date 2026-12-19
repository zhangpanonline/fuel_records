"""网格套利手续费与净收益计算单元测试。"""

from datetime import UTC, datetime
from decimal import Decimal

from domain_okxgrid.calc import compute_metrics, target_sell_price
from domain_okxgrid.constants import GRID_POINTS, build_grid_points

BUY_TIME = datetime(2026, 12, 1, 8, 0, tzinfo=UTC)
SELL_TIME = datetime(2026, 12, 2, 10, 30, tzinfo=UTC)


def test_grid_points() -> None:
    points = build_grid_points()
    assert len(points) == 37
    assert points[0] == Decimal("1200")
    assert points[-1] == Decimal("3000")
    assert GRID_POINTS[1] - GRID_POINTS[0] == Decimal("50")


def test_holding_metrics() -> None:
    m = compute_metrics(
        invest_amount=Decimal("100"),
        buy_fill_price=Decimal("1500"),
        buy_fee_type="maker",
        buy_time=BUY_TIME,
        sell_fill_price=None,
        sell_fee_type=None,
        sell_time=None,
    )
    assert m.status == "holding"
    assert m.buy_fee == Decimal("0.08")  # 100 × 0.08%
    assert abs(m.buy_qty - (Decimal("99.92") / Decimal("1500"))) < Decimal("1e-20")
    assert m.profit is None
    assert m.meets_target is None
    assert m.cycle_duration_seconds is None


def test_sell_at_target_maker_yields_10_percent_net() -> None:
    target = target_sell_price(Decimal("1500"), "maker", "maker")
    m = compute_metrics(
        invest_amount=Decimal("100"),
        buy_fill_price=Decimal("1500"),
        buy_fee_type="maker",
        buy_time=BUY_TIME,
        sell_fill_price=target,
        sell_fee_type="maker",
        sell_time=SELL_TIME,
    )
    assert m.status == "closed"
    assert abs(m.profit - Decimal("10")) < Decimal("1e-15")
    assert abs(m.profit_rate - Decimal("0.10")) < Decimal("1e-15")
    assert m.meets_target is True
    assert m.cycle_duration_seconds == (SELL_TIME - BUY_TIME).total_seconds()
    assert abs(m.sell_net - Decimal("110")) < Decimal("1e-15")


def test_sell_at_target_taker_yields_10_percent_net() -> None:
    target = target_sell_price(Decimal("1500"), "maker", "taker")
    m = compute_metrics(
        invest_amount=Decimal("100"),
        buy_fill_price=Decimal("1500"),
        buy_fee_type="maker",
        buy_time=BUY_TIME,
        sell_fill_price=target,
        sell_fee_type="taker",
        sell_time=SELL_TIME,
    )
    assert m.meets_target is True
    assert abs(m.profit_rate - Decimal("0.10")) < Decimal("1e-15")


def test_sell_amount_mode_ignores_fees() -> None:
    m = compute_metrics(
        invest_amount=Decimal("100"),
        buy_fill_price=Decimal("1500"),
        buy_fee_type="maker",
        buy_time=BUY_TIME,
        sell_fill_price=None,
        sell_fee_type=None,
        sell_time=SELL_TIME,
        sell_amount=Decimal("112.5"),
    )
    assert m.status == "closed"
    assert m.profit == Decimal("12.5")
    assert m.profit_rate == Decimal("0.125")
    assert m.sell_net == Decimal("112.5")
    assert m.buy_fee == Decimal("0")
    assert m.sell_fee == Decimal("0")
    assert m.meets_target is True


def test_sell_at_fixed_table_price_is_meeting_target() -> None:
    m = compute_metrics(
        invest_amount=Decimal("100"),
        buy_fill_price=Decimal("1500"),
        buy_fee_type="maker",
        buy_time=BUY_TIME,
        sell_fill_price=Decimal("1653"),
        sell_fee_type="taker",
        sell_time=SELL_TIME,
    )
    assert m.meets_target is True


def test_sell_below_target_fails_validation() -> None:
    target = target_sell_price(Decimal("1500"), "maker", "taker")
    lower = target * Decimal("0.99")
    m = compute_metrics(
        invest_amount=Decimal("100"),
        buy_fill_price=Decimal("1500"),
        buy_fee_type="maker",
        buy_time=BUY_TIME,
        sell_fill_price=lower,
        sell_fee_type="taker",
        sell_time=SELL_TIME,
    )
    assert m.profit_rate is not None
    assert m.profit_rate < Decimal("0.10")
    assert m.meets_target is False


def test_taker_sell_target_is_higher_than_maker() -> None:
    maker_target = target_sell_price(Decimal("1500"), "maker", "maker")
    taker_target = target_sell_price(Decimal("1500"), "maker", "taker")
    assert taker_target > maker_target
