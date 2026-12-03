"""记账域端到端测试：分类树、CRUD、六卡口径与纯叶子 breakdown。"""

import asyncio  # 官方概念：标准库异步框架；当前实现：同步 fixture 里跑清理协程
import uuid  # 官方概念：标准库 UUID；当前实现：注册唯一测试用户名
from datetime import datetime  # 官方概念：标准库日期时间；当前实现：构造今天的账目时间

import pytest  # 官方概念：pytest 测试框架；当前实现：fixture 管理 TestClient 与数据
from fastapi.testclient import TestClient  # 官方概念：进程内 HTTP 客户端；当前实现：走完整 ASGI 链
from sqlalchemy import text  # 官方概念：原生 SQL 构造；当前实现：清理测试数据

from app.core.database import get_engine  # 当前实现：test 库引擎
from app.main import app  # 当前实现：真实装配的应用

HEADERS = {"X-Database": "test"}
# 官方概念：模块级常量；当前实现：显式打 test 库


async def _clean() -> None:
    """清空记账两张表。"""
    engine = get_engine("test")
    async with engine.begin() as connection:
        await connection.execute(text("delete from expenses"))
        await connection.execute(text("delete from expense_categories"))
    # 官方概念：async with 管理事务；当前实现：先删子表类数据再删分类，避免自引用 FK 干扰


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app, raise_server_exceptions=False)
    # 官方概念：raise_server_exceptions=False 让异常走 handler；当前实现：才能断言裸 detail


@pytest.fixture(scope="module", autouse=True)
def register_test_user(client: TestClient) -> None:
    """模块级注册用户并注入 token。"""
    username = f"expense-{uuid.uuid4().hex[:10]}"
    response = client.post(
        "/api/v1/auth/register",
        headers=HEADERS,
        json={"username": username, "password": "test-pass-123"},
    )
    assert response.status_code == 201, response.text
    HEADERS["Authorization"] = f"Bearer {response.json()['data']['access_token']}"
    # 官方概念：fixture 的副作用在模块内共享；当前实现：所有记账接口都要求 Bearer token


@pytest.fixture(autouse=True)
def clean_tables() -> None:
    asyncio.run(_clean())
    yield
    asyncio.run(_clean())


def _data(response):
    body = response.json()
    assert body["code"] == "0" and body["message"] == "success"
    return body["data"]


def _seed_categories(client: TestClient) -> tuple[int, int, int]:
    """建一条三级分类链，返回三个 id。"""
    l1 = _data(client.post("/api/v1/expenses/categories", headers=HEADERS, json={"name": "日常消费"}))
    l2 = _data(
        client.post(
            "/api/v1/expenses/categories",
            headers=HEADERS,
            json={"name": "餐饮", "parent_id": l1["id"]},
        )
    )
    l3 = _data(
        client.post(
            "/api/v1/expenses/categories",
            headers=HEADERS,
            json={"name": "午餐", "parent_id": l2["id"]},
        )
    )
    return l1["id"], l2["id"], l3["id"]


def _create_expense(client: TestClient, amount: float, when: str, note: str = "") -> dict:
    """创建一条支出。"""
    response = client.post(
        "/api/v1/expenses/",
        headers=HEADERS,
        json={
            "amount": amount,
            "category_l1": "日常消费",
            "category_l2": "餐饮",
            "category_l3": "午餐",
            "note": note,
            "expense_date": when,
        },
    )
    assert response.status_code == 201, response.text
    return _data(response)


def test_category_tree_and_guards(client: TestClient) -> None:
    """分类树递归结构、三级上限与有子节点删除保护。"""
    l1, l2, l3 = _seed_categories(client)
    tree = _data(client.get("/api/v1/expenses/categories", headers=HEADERS))["categories"]
    assert len(tree) == 1 and tree[0]["id"] == l1
    assert tree[0]["level"] == 1 and tree[0]["children"][0]["id"] == l2
    assert tree[0]["children"][0]["children"][0]["id"] == l3
    # 官方概念：嵌套断言验证递归树；当前实现：前端按 level 与 children 渲染三级分类页

    too_deep = client.post(
        "/api/v1/expenses/categories",
        headers=HEADERS,
        json={"name": "四级", "parent_id": l3},
    )
    assert too_deep.status_code == 400
    assert too_deep.json()["detail"] == "分类最多 3 级，不能再添加子分类"
    # 官方概念：接口独立校验，不依赖前端隐藏按钮；当前实现：契约规定的 400 文案

    blocked = client.delete(f"/api/v1/expenses/categories/{l2}", headers=HEADERS)
    assert blocked.status_code == 400 and blocked.json()["detail"] == "请先删除子分类"

    deleted = client.delete(f"/api/v1/expenses/categories/{l3}", headers=HEADERS)
    assert deleted.status_code == 204 and deleted.content == b""


def test_expense_crud_and_filters(client: TestClient) -> None:
    """支出 CRUD、分类路径筛选与日期边界。"""
    _seed_categories(client)
    first = _create_expense(client, 12.5, "2026-12-01T08:30:00", "早餐")
    second = _create_expense(client, 30, "2026-12-20T19:45:00", "晚餐")
    assert first["amount"] == 12.5 and first["note"] == "早餐"
    assert "updated_at" in first

    listing = _data(client.get("/api/v1/expenses/", headers=HEADERS))
    assert listing["total"] == 2 and listing["items"][0]["id"] == second["id"]
    # 官方概念：按 expense_date 倒序；当前实现：12-20 在前

    filtered = _data(
        client.get(
            "/api/v1/expenses/",
            headers=HEADERS,
            params={"start_date": "2026-12-20", "end_date": "2026-12-20", "category_l1": "日常消费"},
        )
    )
    assert filtered["total"] == 1 and filtered["items"][0]["id"] == second["id"]
    # 官方概念：结束日用 time.max，带时分的 19:45 不能被漏掉

    updated = _data(
        client.put(f"/api/v1/expenses/{first['id']}", headers=HEADERS, json={"amount": 15})
    )
    assert updated["amount"] == 15.0

    deleted = client.delete(f"/api/v1/expenses/{second['id']}", headers=HEADERS)
    assert deleted.status_code == 204
    assert _data(client.get("/api/v1/expenses/", headers=HEADERS))["total"] == 1


def test_multi_summary_six_periods(client: TestClient) -> None:
    """六卡：今天的一笔账应同时进入六个区间。"""
    _seed_categories(client)
    amount = 66.6
    _create_expense(client, amount, datetime.now().isoformat(timespec="minutes"))
    summary = _data(client.get("/api/v1/expenses/multi_summary", headers=HEADERS))
    for key in (
        "current_year", "current_month", "current_week",
        "recent_year", "recent_month", "recent_week",
    ):
        assert summary[key] == amount
        # 官方概念：六个周期都包含今天；当前实现：验证 recent_* 不是 v1 的 today-30/today-7 老口径


def test_stats_leaf_breakdown_and_whitelist(client: TestClient) -> None:
    """统计：纯叶子 breakdown 无汇总行；group_by 白名单生效。"""
    _seed_categories(client)
    _create_expense(client, 10, "2026-12-01T08:00:00")
    _create_expense(client, 20, "2026-12-02T09:00:00")

    stats = _data(
        client.get(
            "/api/v1/expenses/stats",
            headers=HEADERS,
            params={"start_date": "2026-12-01", "end_date": "2026-12-31", "group_by": "none"},
        )
    )
    assert stats["total_amount"] == 30.0
    assert stats["record_count"] == 2
    assert stats["avg_daily"] == 0.97
    # 官方概念：avg_daily = 区间总额 / 自然日数（含首尾）；当前实现：12-01~12-31 共 31 天，30/31 四舍五入到 0.97
    breakdown = stats["category_breakdown"]
    assert len(breakdown) == 1
    assert breakdown[0]["category_l1"] == "日常消费"
    assert breakdown[0]["category_l2"] == "餐饮"
    assert breakdown[0]["category_l3"] == "午餐"
    assert breakdown[0]["total"] == 30.0
    # 官方概念：纯叶子口径只有一条明细行；当前实现：若用 ROLLUP 会多出一级/二级/总计行，前端会双算

    monthly = _data(
        client.get(
            "/api/v1/expenses/stats",
            headers=HEADERS,
            params={"start_date": "2026-12-01", "end_date": "2026-12-31", "group_by": "month"},
        )
    )
    assert [item["period"] for item in monthly["items"]] == ["2026-12"]
    assert monthly["items"][0]["total"] == 30.0

    injected = client.get(
        "/api/v1/expenses/stats",
        headers=HEADERS,
        params={
            "start_date": "2026-12-01",
            "end_date": "2026-12-31",
            "group_by": "month; DROP TABLE expenses",
        },
    )
    assert injected.status_code == 422
    # 官方概念：恶意标识符在参数校验阶段被正则白名单拦下；当前实现：知识点 8——值走绑定、标识符走白名单
