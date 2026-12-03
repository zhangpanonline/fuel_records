"""油耗域端到端测试：九个接口、统一信封、日期过滤与派生字段重算。"""

import asyncio  # 官方概念：标准库异步框架；当前实现：测试里用 asyncio.run 跑清理协程
import uuid  # 官方概念：标准库 UUID 生成器；当前实现：为每个测试模块注册唯一用户名，避免跨模块冲突

import pytest  # 官方概念：pytest 是测试框架，fixture 提供可复用测试资源；当前实现：用 fixture 管理 TestClient 与测试数据
from fastapi.testclient import TestClient  # 官方概念：TestClient 在进程内模拟 HTTP，走完整 ASGI 链；当前实现：验证中间件+异常+路由的组合行为
from sqlalchemy import text  # 官方概念：text 构造原生 SQL；当前实现：只用于测试数据清理

from app.core.database import get_engine  # 当前实现：拿到 test 库引擎
from app.main import app  # 当前实现：真实装配后的 ASGI 应用

HEADERS = {"X-Database": "test"}
# 官方概念：模块级常量供所有请求复用；当前实现：显式指定 test 库，绝不误写 prod


async def _clean() -> None:
    """清空 test 库的油耗表，保证用例互不污染。"""
    # 官方概念：async 函数必须 await；当前实现：用 asyncio.run 在同步 fixture 里调用
    engine = get_engine("test")
    async with engine.begin() as connection:
        await connection.execute(text("delete from fuel_records"))
        await connection.execute(text("delete from vehicles"))
    # 官方概念：async with 自动提交/回滚；当前实现：独立事务清理，不影响 TestClient 的循环


@pytest.fixture(scope="module")
def client() -> TestClient:
    """模块级复用一个 TestClient。"""
    return TestClient(app, raise_server_exceptions=False)
    # 官方概念：raise_server_exceptions=False 让路由内异常走完整 handler 链；当前实现：才能断言 404/400 的真实响应体


@pytest.fixture(scope="module", autouse=True)
def register_test_user(client: TestClient) -> None:
    """模块级注册用户，把 token 注入 HEADERS。"""
    # 官方概念：autouse fixture 对本模块所有用例自动生效；当前实现：业务接口现在要求 Bearer token
    username = f"fuel-{uuid.uuid4().hex[:10]}"
    response = client.post(
        "/api/v1/auth/register",
        headers=HEADERS,
        json={"username": username, "password": "test-pass-123"},
    )
    assert response.status_code == 201, response.text
    HEADERS["Authorization"] = f"Bearer {response.json()['data']['access_token']}"
    # 官方概念：HTTP 请求头是普通字典；当前实现：后续所有请求复用同一个 token


@pytest.fixture(autouse=True)
def clean_tables() -> None:
    """每个用例前后各清一次表。"""
    asyncio.run(_clean())
    yield
    asyncio.run(_clean())
    # 官方概念：yield fixture 在测试前执行 yield 前代码、测试后执行 yield 后代码；当前实现：前后都清，失败用例也不留脏数据


def _data(response):
    """从统一信封中取 data。"""
    body = response.json()
    assert body["code"] == "0" and body["message"] == "success"
    return body["data"]


def _create_vehicle(client: TestClient, name: str = "test-bike") -> dict:
    """创建一个测试车辆，返回出参 dict。"""
    response = client.post(
        "/api/v1/vehicles/",
        headers=HEADERS,
        json={"name": name, "plate": "京A123", "initial_mileage": 100},
    )
    assert response.status_code == 201
    return _data(response)


def test_vehicle_create_and_list(client: TestClient) -> None:
    """车辆创建返回 201，列表是裸数组（信封解包后）。"""
    created = _create_vehicle(client)
    assert created["user_id"] >= 1

    assert created["is_active"] is True
    assert created["initial_mileage"] == 100.0

    response = client.get("/api/v1/vehicles/", headers=HEADERS)
    assert response.status_code == 200
    vehicles = _data(response)
    assert isinstance(vehicles, list) and len(vehicles) == 1
    assert vehicles[0]["name"] == "test-bike"


def test_record_crud_and_derived_fields(client: TestClient) -> None:
    """记录创建/列表/改价/删除：单价重算、基线判定、204 空响应。"""
    vehicle = _create_vehicle(client)
    vehicle_id = vehicle["id"]

    created = _data(
        client.post(
            "/api/v1/records/",
            headers=HEADERS,
            json={
                "vehicle_id": vehicle_id,
                "mileage": 200,
                "fuel_volume": 10,
                "fuel_cost": 80,
                "record_date": "2026-12-01T10:00:00",
            },
        )
    )
    assert created["unit_price"] == 8.0
    assert created["is_baseline"] is True
    assert created["fuel_consumption"] == 10.0
    # 官方概念：断言派生值而非只断言状态码；当前实现：油价=(80/10)，油耗=10/(200-100)*100=10

    second = _data(
        client.post(
            "/api/v1/records/",
            headers=HEADERS,
            json={
                "vehicle_id": vehicle_id,
                "mileage": 400,
                "fuel_volume": 20,
                "fuel_cost": 150,
                "record_date": "2026-12-05T10:00:00",
            },
        )
    )
    assert second["is_baseline"] is False
    assert second["unit_price"] == 7.5

    listing = _data(client.get("/api/v1/records/", headers=HEADERS))
    assert listing["total"] == 2
    assert [r["id"] for r in listing["records"]] == [second["id"], created["id"]]
    # 官方概念：列表按时间倒序；当前实现：12-05 在前

    filtered = _data(
        client.get(
            "/api/v1/records/",
            headers=HEADERS,
            params={"start_date": "2026-12-05", "end_date": "2026-12-05"},
        )
    )
    assert filtered["total"] == 1 and filtered["records"][0]["id"] == second["id"]
    # 官方概念：日期过滤必须真实生效；当前实现：前端切时段改 queryKey，后端不能忽略

    updated = _data(
        client.put(
            f"/api/v1/records/{second['id']}",
            headers=HEADERS,
            json={"fuel_cost": 200},
        )
    )
    assert updated["unit_price"] == 10.0
    # 官方概念：PUT 后派生字段必须跟随源字段；当前实现：契约明确要求油价不显示旧值

    deleted = client.delete(f"/api/v1/records/{created['id']}", headers=HEADERS)
    assert deleted.status_code == 204 and deleted.content == b""
    # 官方概念：204 无响应体；当前实现：信封中间件放行无 body 状态码
    assert _data(client.get("/api/v1/records/", headers=HEADERS))["total"] == 1


def test_stats_endpoints_and_date_filter(client: TestClient) -> None:
    """统计三接口：日期范围真实生效，group_by 白名单生效。"""
    vehicle_id = _create_vehicle(client)["id"]
    for mileage, cost, day in [(200, 80, 1), (400, 120, 20)]:
        _data(
            client.post(
                "/api/v1/records/",
                headers=HEADERS,
                json={
                    "vehicle_id": vehicle_id,
                    "mileage": mileage,
                    "fuel_volume": 10,
                    "fuel_cost": cost,
                    "record_date": f"2026-12-{day:02d}T10:00:00",
                },
            )
        )

    summary = _data(client.get("/api/v1/stats/summary", headers=HEADERS, params={"vehicle_id": vehicle_id}))
    assert summary["record_count"] == 2
    assert summary["total_mileage"] == 200.0
    assert summary["total_fuel_cost"] == 200.0
    # 官方概念：总量来自单条聚合；当前实现：里程差 max-min=400-200=200

    narrowed = _data(
        client.get(
            "/api/v1/stats/summary",
            headers=HEADERS,
            params={"vehicle_id": vehicle_id, "start_date": "2026-12-20", "end_date": "2026-12-20"},
        )
    )
    assert narrowed["record_count"] == 1 and narrowed["total_fuel_cost"] == 120.0
    # 官方概念：不同日期范围应返回不同数字；当前实现：这是前端切时段能否生效的关键回归点

    timeline = _data(
        client.get(
            "/api/v1/stats/timeline",
            headers=HEADERS,
            params={"vehicle_id": vehicle_id, "group_by": "day"},
        )
    )
    assert [item["period"] for item in timeline["items"]] == ["2026-12-01", "2026-12-20"]
    monthly = _data(client.get("/api/v1/stats/monthly", headers=HEADERS, params={"vehicle_id": vehicle_id}))
    assert monthly["months"][0]["period"] == "2026-12"
    assert monthly["months"][0]["count"] == 2


def test_business_errors_are_bare_detail(client: TestClient) -> None:
    """业务异常返回裸 {detail}，不套信封；里程冲突为 400，资源不存在为 404。"""
    vehicle_id = _create_vehicle(client)["id"]
    _data(
        client.post(
            "/api/v1/records/",
            headers=HEADERS,
            json={"vehicle_id": vehicle_id, "mileage": 200, "fuel_volume": 10, "fuel_cost": 80},
        )
    )

    invalid = client.post(
        "/api/v1/records/",
        headers=HEADERS,
        json={"vehicle_id": vehicle_id, "mileage": 150, "fuel_volume": 10, "fuel_cost": 80},
    )
    assert invalid.status_code == 400 and "detail" in invalid.json()
    assert "code" not in invalid.json()
    # 官方概念：错误响应保持裸 detail；当前实现：批 5 的 exception_handled 标记放行错误响应

    missing = client.put(
        "/api/v1/records/99999", headers=HEADERS, json={"note": "x"}
    )
    assert missing.status_code == 404 and missing.json()["detail"]

    bad_group = client.get(
        "/api/v1/stats/timeline",
        headers=HEADERS,
        params={"vehicle_id": vehicle_id, "group_by": "year;drop table vehicles"},
    )
    assert bad_group.status_code == 422
    # 官方概念：正则白名单在参数校验阶段就拦下；当前实现：知识点 8——标识符不进 SQL，恶意字符串直接 422
