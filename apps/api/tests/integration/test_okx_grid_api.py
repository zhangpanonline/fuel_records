"""网格套利域端到端测试：鉴权、网格/统计、交易循环 CRUD、10% 校验与用户隔离。"""

import uuid
from collections.abc import Iterator
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.database import get_engine
from app.main import app
from domain_okxgrid.calc import target_sell_price

HEADERS = {"X-Database": "test"}


async def _clean() -> None:
    """清空 test 库网格套利表，保证用例互不污染。"""
    engine = get_engine("test")
    async with engine.begin() as connection:
        await connection.execute(text("delete from okx_grid_cycles"))
        await connection.execute(text("delete from okx_grid_point_states"))


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    # 上下文管理器让整个模块的所有请求共用同一个事件循环/引擎桶，避免每次请求各建连接池耗尽 PG max_connections
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture(scope="module", autouse=True)
def register_test_user(client: TestClient) -> None:
    """模块级注册用户，把 token 注入 HEADERS。"""
    username = f"okxgrid-{uuid.uuid4().hex[:10]}"
    response = client.post(
        "/api/v1/auth/register",
        headers=HEADERS,
        json={"username": username, "password": "test-pass-123"},
    )
    assert response.status_code == 201, response.text
    HEADERS["Authorization"] = f"Bearer {response.json()['data']['access_token']}"


@pytest.fixture(autouse=True)
def clean_tables(client: TestClient) -> Iterator[None]:
    assert client.portal is not None
    client.portal.call(_clean)
    yield
    client.portal.call(_clean)


def _data(response):
    body = response.json()
    assert body["code"] == "0" and body["message"] == "success"
    return body["data"]


def _create_buy(
    client: TestClient,
    *,
    grid_price: float = 1500,
    invest_amount: float = 100,
    buy_time: str = "2026-12-01T08:00:00Z",
    buy_fill_price: float = 1500,
) -> dict:
    response = client.post(
        "/api/v1/okx-grid/cycles",
        headers=HEADERS,
        json={
            "grid_price": grid_price,
            "invest_amount": invest_amount,
            "buy_time": buy_time,
            "buy_fill_price": buy_fill_price,
            "buy_fee_type": "maker",
        },
    )
    assert response.status_code == 201, response.text
    return _data(response)


def test_requires_auth(client: TestClient) -> None:
    # 不带 Authorization 头（HEADERS 已被 register fixture 注入 token），验证鉴权兜底
    response = client.get("/api/v1/okx-grid/grid", headers={"X-Database": "test"})
    assert response.status_code == 401
    assert "detail" in response.json() and "code" not in response.json()


def test_initial_grid_and_stats(client: TestClient) -> None:
    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    assert len(grid["points"]) == 37
    assert grid["points"][0]["price"] == 1200
    assert grid["points"][-1]["price"] == 3000
    assert all(p["status"] == "idle" and p["next_invest_amount"] == 100 for p in grid["points"])
    assert all(p["is_active"] is False for p in grid["points"])

    stats = _data(client.get("/api/v1/okx-grid/stats", headers=HEADERS))
    assert stats["total_profit"] == 0
    assert stats["holding_count"] == 0
    assert stats["grid_point_count"] == 37


def test_full_cycle_rollover_and_stats(client: TestClient) -> None:
    buy = _create_buy(client)
    assert buy["status"] == "holding"
    assert buy["buy_fee"] == pytest.approx(0.08)
    assert buy["target_sell_price_maker"] == pytest.approx(1652.643171, abs=1e-6)

    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    point = next(p for p in grid["points"] if p["price"] == 1500)
    assert point["status"] == "holding"
    assert point["holding_cycle"]["id"] == buy["id"]
    assert point["cycle_count"] == 0

    stats = _data(client.get("/api/v1/okx-grid/stats", headers=HEADERS))
    assert stats["holding_count"] == 1
    assert stats["total_buy_count"] == 1
    assert stats["total_trade_count"] == 1

    target = target_sell_price(Decimal("1500"), "maker", "maker")
    sell_resp = client.post(
        f"/api/v1/okx-grid/cycles/{buy['id']}/sell",
        headers=HEADERS,
        json={
            "sell_time": "2026-12-02T10:30:00Z",
            "sell_fill_price": str(target),
            "sell_fee_type": "maker",
        },
    )
    assert sell_resp.status_code == 200, sell_resp.text
    closed = _data(sell_resp)
    assert closed["status"] == "closed"
    assert closed["profit"] == pytest.approx(10.0, abs=1e-6)
    assert closed["profit_rate"] == pytest.approx(0.10, abs=1e-8)
    assert closed["meets_target"] is True
    assert closed["sell_net"] == pytest.approx(110.0, abs=1e-6)
    assert closed["cycle_duration_seconds"] == pytest.approx(26.5 * 3600)

    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    point = next(p for p in grid["points"] if p["price"] == 1500)
    assert point["status"] == "idle"
    assert point["cycle_count"] == 1
    assert point["next_invest_amount"] == pytest.approx(110.0, abs=1e-6)
    assert point["total_profit"] == pytest.approx(10.0, abs=1e-6)

    stats = _data(client.get("/api/v1/okx-grid/stats", headers=HEADERS))
    assert stats["total_profit"] == pytest.approx(10.0, abs=1e-6)
    assert stats["total_cycle_count"] == 1
    assert stats["total_sell_count"] == 1
    assert stats["total_trade_count"] == 2
    assert stats["holding_count"] == 0


def test_point_active_indicator(client: TestClient) -> None:
    buy = _create_buy(client)
    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    point = next(p for p in grid["points"] if p["price"] == 1500)
    assert point["is_active"] is False

    toggled = client.patch(
        "/api/v1/okx-grid/points/1500/active",
        headers=HEADERS,
        json={"is_active": True},
    )
    assert toggled.status_code == 200, toggled.text
    assert _data(toggled)["is_active"] is True
    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    assert next(p for p in grid["points"] if p["price"] == 1500)["is_active"] is True

    # 记录卖出后该点再次自动进入中断（红）
    sell_resp = client.post(
        f"/api/v1/okx-grid/cycles/{buy['id']}/sell",
        headers=HEADERS,
        json={
            "sell_time": "2026-12-02T10:30:00Z",
            "sell_fill_price": 1700,
            "sell_fee_type": "maker",
        },
    )
    assert sell_resp.status_code == 200, sell_resp.text
    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    assert next(p for p in grid["points"] if p["price"] == 1500)["is_active"] is False

    bad = client.patch(
        "/api/v1/okx-grid/points/1234/active",
        headers=HEADERS,
        json={"is_active": True},
    )
    assert bad.status_code == 400


def test_duplicate_open_cycle_rejected(client: TestClient) -> None:
    _create_buy(client)
    response = client.post(
        "/api/v1/okx-grid/cycles",
        headers=HEADERS,
        json={
            "grid_price": 1500,
            "invest_amount": 100,
            "buy_time": "2026-12-02T08:00:00Z",
            "buy_fill_price": 1498,
            "buy_fee_type": "maker",
        },
    )
    assert response.status_code == 400
    assert "持仓" in response.json()["detail"]


def test_validation_errors(client: TestClient) -> None:
    base = {
        "grid_price": 1500,
        "invest_amount": 100,
        "buy_time": "2026-12-01T08:00:00Z",
        "buy_fill_price": 1500,
        "buy_fee_type": "maker",
    }
    assert (
        client.post("/api/v1/okx-grid/cycles", headers=HEADERS, json={**base, "grid_price": 1234}).status_code
        == 422
    )
    assert (
        client.post("/api/v1/okx-grid/cycles", headers=HEADERS, json={**base, "invest_amount": 0}).status_code
        == 422
    )
    # 只填卖出时间不填卖出价
    assert (
        client.post(
            "/api/v1/okx-grid/cycles",
            headers=HEADERS,
            json={**base, "sell_time": "2026-12-02T08:00:00Z"},
        ).status_code
        == 422
    )


def test_complete_cycle_create_edit_and_delete(client: TestClient) -> None:
    target = target_sell_price(Decimal("1300"), "maker", "maker")
    created = client.post(
        "/api/v1/okx-grid/cycles",
        headers=HEADERS,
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
    assert created.status_code == 201, created.text
    cycle = _data(created)
    assert cycle["status"] == "closed"
    assert cycle["meets_target"] is True

    # 编辑金额与备注
    patched = client.patch(
        f"/api/v1/okx-grid/cycles/{cycle['id']}",
        headers=HEADERS,
        json={"invest_amount": 120, "note": "补录"},
    )
    assert patched.status_code == 200, patched.text
    assert _data(patched)["invest_amount"] == 120
    assert _data(patched)["note"] == "补录"

    # 只清空卖出时间 → 400
    bad = client.patch(
        f"/api/v1/okx-grid/cycles/{cycle['id']}",
        headers=HEADERS,
        json={"sell_time": None},
    )
    assert bad.status_code == 400

    # 卖出字段同时清空 → 回到持仓中，网格点显示持仓
    reopened = client.patch(
        f"/api/v1/okx-grid/cycles/{cycle['id']}",
        headers=HEADERS,
        json={"sell_time": None, "sell_fill_price": None},
    )
    assert reopened.status_code == 200
    assert _data(reopened)["status"] == "holding"
    grid = _data(client.get("/api/v1/okx-grid/grid", headers=HEADERS))
    point = next(p for p in grid["points"] if p["price"] == 1300)
    assert point["status"] == "holding"

    # 列表过滤
    assert len(_data(client.get("/api/v1/okx-grid/cycles", headers=HEADERS))) == 1
    assert len(
        _data(client.get("/api/v1/okx-grid/cycles", headers=HEADERS, params={"status": "holding"}))
    ) == 1
    assert (
        len(
            _data(client.get("/api/v1/okx-grid/cycles", headers=HEADERS, params={"status": "closed"}))
        )
        == 0
    )

    # 删除 → 204，再查 404
    deleted = client.delete(f"/api/v1/okx-grid/cycles/{cycle['id']}", headers=HEADERS)
    assert deleted.status_code == 204
    assert client.get(f"/api/v1/okx-grid/cycles/{cycle['id']}", headers=HEADERS).status_code == 404


def test_user_isolation(client: TestClient) -> None:
    buy = _create_buy(client)

    other_username = f"okxgrid-other-{uuid.uuid4().hex[:8]}"
    register = client.post(
        "/api/v1/auth/register",
        headers=HEADERS,
        json={"username": other_username, "password": "test-pass-123"},
    )
    assert register.status_code == 201, register.text
    other_headers = {
        "X-Database": "test",
        "Authorization": f"Bearer {register.json()['data']['access_token']}",
    }
    # 其他用户看不到该记录，也可以在同一网格点独立创建持仓
    assert client.get(f"/api/v1/okx-grid/cycles/{buy['id']}", headers=other_headers).status_code == 404
    other_grid = _data(client.get("/api/v1/okx-grid/grid", headers=other_headers))
    assert all(p["status"] == "idle" for p in other_grid["points"])
    other_buy = client.post(
        "/api/v1/okx-grid/cycles",
        headers=other_headers,
        json={
            "grid_price": 1500,
            "invest_amount": 100,
            "buy_time": "2026-12-01T08:00:00Z",
            "buy_fill_price": 1500,
            "buy_fee_type": "maker",
        },
    )
    assert other_buy.status_code == 201
