"""接口测试：覆盖记录增改删、网格状态、循环滚动、10% 校验与统计。"""

from collections.abc import Iterator
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.calc import target_sell_price
from app.main import create_app


@pytest.fixture
def client(tmp_path) -> Iterator[TestClient]:
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'test.db'}"
    with TestClient(create_app(database_url=db_url)) as test_client:
        yield test_client


def _create_buy(
    client: TestClient,
    *,
    grid_price: float = 1500,
    invest_amount: float = 100,
    buy_time: str = "2026-12-01T08:00:00Z",
    buy_fill_price: float = 1500,
    buy_fee_type: str = "maker",
) -> dict:
    resp = client.post(
        "/api/cycles",
        json={
            "grid_price": grid_price,
            "invest_amount": invest_amount,
            "buy_time": buy_time,
            "buy_fill_price": buy_fill_price,
            "buy_fee_type": buy_fee_type,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _point(client: TestClient, price: float) -> dict:
    data = client.get("/api/grid").json()
    return next(p for p in data["points"] if p["price"] == price)


def test_config_and_grid_initial_state(client: TestClient) -> None:
    config = client.get("/api/config").json()
    assert config["min_price"] == 1200
    assert config["max_price"] == 3000
    assert config["step"] == 50
    assert config["initial_invest_amount"] == 100
    assert config["take_profit_rate"] == 0.10
    assert config["maker_fee_rate"] == 0.0008
    assert config["taker_fee_rate"] == 0.001

    grid = client.get("/api/grid").json()
    assert len(grid["points"]) == 37
    assert grid["points"][0]["price"] == 1200
    assert grid["points"][-1]["price"] == 3000
    assert all(p["status"] == "idle" for p in grid["points"])
    assert all(p["cycle_count"] == 0 for p in grid["points"])
    assert all(p["next_invest_amount"] == 100 for p in grid["points"])


def test_buy_then_sell_rolls_capital_and_checks_10_percent(client: TestClient) -> None:
    # 1. 记录买入
    buy = _create_buy(client)
    assert buy["status"] == "holding"
    assert buy["buy_fee"] == pytest.approx(0.08)
    assert buy["profit"] is None

    point = _point(client, 1500)
    assert point["status"] == "holding"
    assert point["holding_cycle"]["id"] == buy["id"]
    assert point["cycle_count"] == 0
    assert point["next_invest_amount"] == 100

    stats = client.get("/api/stats").json()
    assert stats["holding_count"] == 1
    assert stats["total_buy_count"] == 1
    assert stats["total_sell_count"] == 0
    assert stats["total_trade_count"] == 1
    assert stats["total_profit"] == 0
    assert stats["total_fees"] == pytest.approx(0.08)

    # 2. 按 10% 净盈利目标价卖出（挂单卖出 0.08%）
    target = target_sell_price(Decimal("1500"), "maker", "maker")
    sell_resp = client.post(
        f"/api/cycles/{buy['id']}/sell",
        json={
            "sell_time": "2026-12-02T10:30:00Z",
            "sell_fill_price": str(target),
            "sell_fee_type": "maker",
        },
    )
    assert sell_resp.status_code == 200, sell_resp.text
    closed = sell_resp.json()
    assert closed["status"] == "closed"
    assert closed["profit"] == pytest.approx(10.0, abs=1e-6)
    assert closed["profit_rate"] == pytest.approx(0.10, abs=1e-8)
    assert closed["meets_target"] is True
    assert closed["sell_net"] == pytest.approx(110.0, abs=1e-6)
    assert closed["cycle_duration_seconds"] == pytest.approx(26.5 * 3600)

    # 3. 卖出后该点本金+盈利滚动为下一次投入金额
    point = _point(client, 1500)
    assert point["status"] == "idle"
    assert point["cycle_count"] == 1
    assert point["next_invest_amount"] == pytest.approx(110.0, abs=1e-6)
    assert point["total_profit"] == pytest.approx(10.0, abs=1e-6)
    assert point["holding_cycle"] is None

    # 4. 汇总统计
    stats = client.get("/api/stats").json()
    assert stats["total_profit"] == pytest.approx(10.0, abs=1e-6)
    assert stats["total_cycle_count"] == 1
    assert stats["total_buy_count"] == 1
    assert stats["total_sell_count"] == 1
    assert stats["total_trade_count"] == 2
    assert stats["holding_count"] == 0
    assert stats["holding_invest_amount"] == 0
    assert stats["total_fees"] > 0.08

    # 5. 下一轮买入用滚动后的金额
    next_buy = _create_buy(
        client,
        invest_amount=110,
        buy_time="2026-12-03T08:00:00Z",
        buy_fill_price=1500,
    )
    assert next_buy["invest_amount"] == 110
    point = _point(client, 1500)
    assert point["status"] == "holding"
    assert point["cycle_count"] == 1
    assert point["next_invest_amount"] == 110


def test_sell_below_target_is_recorded_but_flagged(client: TestClient) -> None:
    buy = _create_buy(client)
    target = target_sell_price(Decimal("1500"), "maker", "taker")
    below = (target * Decimal("0.99")).quantize(Decimal("0.01"))
    resp = client.post(
        f"/api/cycles/{buy['id']}/sell",
        json={
            "sell_time": "2026-12-02T10:30:00Z",
            "sell_fill_price": str(below),
            "sell_fee_type": "taker",
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["meets_target"] is False
    assert data["profit_rate"] < 0.10


def test_duplicate_open_cycle_at_same_point_is_rejected(client: TestClient) -> None:
    _create_buy(client)
    resp = client.post(
        "/api/cycles",
        json={
            "grid_price": 1500,
            "invest_amount": 100,
            "buy_time": "2026-12-02T08:00:00Z",
            "buy_fill_price": 1498,
            "buy_fee_type": "maker",
        },
    )
    assert resp.status_code == 409
    assert "持仓" in resp.json()["detail"]


def test_create_validation(client: TestClient) -> None:
    base = {
        "grid_price": 1500,
        "invest_amount": 100,
        "buy_time": "2026-12-01T08:00:00Z",
        "buy_fill_price": 1500,
        "buy_fee_type": "maker",
    }
    # 非网格点价格
    assert client.post("/api/cycles", json={**base, "grid_price": 1234}).status_code == 422
    # 投入金额非正
    assert client.post("/api/cycles", json={**base, "invest_amount": 0}).status_code == 422
    # 卖出时间早于买入时间
    resp = client.post(
        "/api/cycles",
        json={
            **base,
            "sell_time": "2026-11-30T08:00:00Z",
            "sell_fill_price": 1655,
            "sell_fee_type": "maker",
        },
    )
    assert resp.status_code == 422
    # 只填卖出时间不填卖出价
    resp = client.post("/api/cycles", json={**base, "sell_time": "2026-12-02T08:00:00Z"})
    assert resp.status_code == 422
    # 无效手续费类型
    assert client.post("/api/cycles", json={**base, "buy_fee_type": "vip"}).status_code == 422


def test_complete_cycle_can_be_created_in_one_request(client: TestClient) -> None:
    target = target_sell_price(Decimal("1300"), "maker", "maker")
    resp = client.post(
        "/api/cycles",
        json={
            "grid_price": 1300,
            "invest_amount": 100,
            "buy_time": "2026-12-01T08:00:00Z",
            "buy_fill_price": 1300,
            "buy_fee_type": "maker",
            "sell_time": "2026-12-01T20:00:00Z",
            "sell_fill_price": str(target),
            "sell_fee_type": "maker",
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["status"] == "closed"
    assert data["meets_target"] is True
    assert _point(client, 1300)["cycle_count"] == 1


def test_edit_record_and_clear_sell(client: TestClient) -> None:
    buy = _create_buy(client)
    target = target_sell_price(Decimal("1500"), "maker", "maker")
    client.post(
        f"/api/cycles/{buy['id']}/sell",
        json={
            "sell_time": "2026-12-02T10:30:00Z",
            "sell_fill_price": str(target),
            "sell_fee_type": "maker",
        },
    )

    # 修改买入成交价与投入金额、备注
    patch = client.patch(
        f"/api/cycles/{buy['id']}",
        json={"invest_amount": 120, "buy_fill_price": 1490, "note": "手动补录"},
    )
    assert patch.status_code == 200, patch.text
    updated = patch.json()
    assert updated["invest_amount"] == 120
    assert updated["note"] == "手动补录"
    assert updated["buy_fee"] == pytest.approx(0.096)

    # 只清空卖出时间应报 422
    bad = client.patch(f"/api/cycles/{buy['id']}", json={"sell_time": None})
    assert bad.status_code == 422

    # 同时清空卖出时间和卖出价 → 回到持仓中
    reopen = client.patch(
        f"/api/cycles/{buy['id']}", json={"sell_time": None, "sell_fill_price": None}
    )
    assert reopen.status_code == 200, reopen.text
    reopened = reopen.json()
    assert reopened["status"] == "holding"
    assert reopened["sell_fee_type"] is None
    assert _point(client, 1500)["status"] == "holding"

    # 非法网格价
    assert client.patch(f"/api/cycles/{buy['id']}", json={"grid_price": 1234}).status_code == 422
    # 不可把必填字段置空
    assert client.patch(f"/api/cycles/{buy['id']}", json={"buy_time": None}).status_code == 422


def test_edit_cannot_move_open_cycle_onto_holding_point(client: TestClient) -> None:
    first = _create_buy(client, grid_price=1500)
    second = _create_buy(client, grid_price=1600)
    resp = client.patch(f"/api/cycles/{second['id']}", json={"grid_price": 1500})
    assert resp.status_code == 409
    # 原记录仍有效
    assert client.get(f"/api/cycles/{first['id']}").status_code == 200


def test_delete_record(client: TestClient) -> None:
    buy = _create_buy(client)
    resp = client.delete(f"/api/cycles/{buy['id']}")
    assert resp.status_code == 204
    assert client.get(f"/api/cycles/{buy['id']}").status_code == 404
    assert client.delete(f"/api/cycles/{buy['id']}").status_code == 404
    point = _point(client, 1500)
    assert point["status"] == "idle"
    assert point["next_invest_amount"] == 100


def test_list_cycles_filters(client: TestClient) -> None:
    buy1 = _create_buy(client, grid_price=1500)
    _create_buy(client, grid_price=1600)
    target = target_sell_price(Decimal("1500"), "maker", "maker")
    client.post(
        f"/api/cycles/{buy1['id']}/sell",
        json={
            "sell_time": "2026-12-02T10:30:00Z",
            "sell_fill_price": str(target),
            "sell_fee_type": "maker",
        },
    )

    all_items = client.get("/api/cycles").json()
    assert len(all_items) == 2
    # 按买入时间倒序
    assert all_items[0]["id"] == buy1["id"] or all_items[0]["buy_time"] >= all_items[1]["buy_time"]

    holding = client.get("/api/cycles", params={"status": "holding"}).json()
    assert len(holding) == 1
    assert holding[0]["grid_price"] == 1600

    closed = client.get("/api/cycles", params={"status": "closed"}).json()
    assert len(closed) == 1
    assert closed[0]["grid_price"] == 1500

    by_point = client.get("/api/cycles", params={"grid_price": 1500}).json()
    assert len(by_point) == 1
    assert by_point[0]["id"] == buy1["id"]


def test_sell_validation_and_conflict(client: TestClient) -> None:
    buy = _create_buy(client)
    # 卖出时间早于买入时间
    resp = client.post(
        f"/api/cycles/{buy['id']}/sell",
        json={"sell_time": "2026-11-30T00:00:00Z", "sell_fill_price": 1700},
    )
    assert resp.status_code == 422
    # 正常卖出
    resp = client.post(
        f"/api/cycles/{buy['id']}/sell",
        json={"sell_time": "2026-12-02T00:00:00Z", "sell_fill_price": 1700},
    )
    assert resp.status_code == 200
    # 重复卖出
    resp = client.post(
        f"/api/cycles/{buy['id']}/sell",
        json={"sell_time": "2026-12-03T00:00:00Z", "sell_fill_price": 1700},
    )
    assert resp.status_code == 409
    # 不存在的记录
    assert (
        client.post(
            "/api/cycles/99999/sell",
            json={"sell_time": "2026-12-02T00:00:00Z", "sell_fill_price": 1700},
        ).status_code
        == 404
    )
    assert client.get("/api/cycles/99999").status_code == 404

