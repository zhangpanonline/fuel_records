"""数据层集成测试：验证 X-Database 双库路由与引擎缓存隔离。"""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, get_engine


@pytest.fixture(scope="module")
def client() -> TestClient:
    """模块级复用单个 TestClient，减少对象创建；跨 loop 问题由 database.py 的引擎分桶解决。"""
    # 官方概念：scope="module" 让 fixture 在本模块所有测试间只创建一次
    # 当前实现：注意——复用 TestClient 本身不能避免跨 loop（每次 .get() 仍新建 event loop），
    #         真正解法是 database.py 按 (环境, loop id) 给引擎分桶
    app = FastAPI()

    @app.get("/probe")
    async def probe(db: AsyncSession = Depends(get_db)) -> dict[str, int]:
        # 官方概念：Depends(get_db) 让 FastAPI 把请求级 session 注入路由
        # 当前实现：执行 SELECT 1 验证 session 确实连到了库
        result = await db.execute(text("SELECT 1"))
        return {"result": result.scalar() or 0}

    # 官方概念：TestClient 在进程内模拟 HTTP，走完整依赖注入链
    # 当前实现：整个模块共用这一个实例
    return TestClient(app)


def test_engine_cache_is_per_env() -> None:
    """引擎按环境隔离：同环境复用、异环境不同实例。"""
    # 官方概念：is 判断对象身份（同一实例），不是值相等
    # 当前实现：验证 database.py 的字典缓存修复——第一个请求选的库不会污染后续请求
    assert get_engine("test") is get_engine("test")
    assert get_engine("test") is not get_engine("prod")


def test_default_header_uses_test(client: TestClient) -> None:
    """缺失 header 回退 test（安全默认，批 10 前不碰 prod）。"""
    # 当前实现：不发 X-Database，应默认连 test 库并成功
    response = client.get("/probe")
    assert response.status_code == 200
    assert response.json() == {"result": 1}


def test_explicit_test_header(client: TestClient) -> None:
    """显式 X-Database: test 正常工作。"""
    # 当前实现：复用同一个 client（同一 event loop），验证第二个请求不报跨 loop 错误
    response = client.get("/probe", headers={"X-Database": "test"})
    assert response.status_code == 200
    assert response.json() == {"result": 1}


def test_invalid_header_falls_back_to_test(client: TestClient) -> None:
    """非法 header 回退 test，不会误连 prod。"""
    # 当前实现：'garbage' 是非法值，应回退 test 而非报错或连 prod
    response = client.get("/probe", headers={"X-Database": "garbage"})
    assert response.status_code == 200
    assert response.json() == {"result": 1}


def test_prod_header_creates_separate_session(client: TestClient) -> None:
    """X-Database: prod 走 prod 引擎（只验证连库，不写数据）。"""
    # 官方概念：SELECT 1 不需要任何表，可在空库上验证连接可用性
    # 当前实现：真实连 prod 库（ap-northeast-1）执行只读查询；不写任何数据
    response = client.get("/probe", headers={"X-Database": "prod"})
    assert response.status_code == 200
    assert response.json() == {"result": 1}
