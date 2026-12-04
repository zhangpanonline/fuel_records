"""发布产物测试：APK 从 v2 库读取，公开接口无需 X-Database 也能走 prod。"""

import asyncio  # 官方概念：标准库异步框架；当前实现：同步测试里执行异步清理/播种

import pytest  # 官方概念：pytest 测试框架；当前实现：fixture 管理测试数据
from fastapi.testclient import TestClient  # 官方概念：进程内 HTTP 客户端；当前实现：走完整中间件链
from app.core.database import get_engine  # 当前实现：test 库引擎
from app.main import app  # 当前实现：装配后的应用
from app.model import AppArtifact  # 当前实现：发布产物 ORM 模型

HEADERS = {"X-Database": "test"}
# 官方概念：显式切测试库；当前实现：发布依赖默认 prod，测试必须显式声明 test

APK_BYTES = b"PK\x03\x04fake-apk-for-download-test"
# 官方概念：bytes 字面量；当前实现：只需 ZIP 头 + 可比对内容，不必放真 APK


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app, raise_server_exceptions=False)
    # 官方概念：raise_server_exceptions=False 让异常走统一 handler；当前实现：与其余集成测试一致


@pytest.fixture(autouse=True)
def seed_artifact() -> None:
    """每个用例前后各清一次产物表，避免测试间互相污染。"""
    async def run() -> None:
        engine = get_engine("test")
        async with engine.begin() as connection:
            await connection.execute(AppArtifact.__table__.delete())
            await connection.execute(
                AppArtifact.__table__.insert().values(
                    name="apk",
                    content=APK_BYTES,
                    content_type="application/vnd.android.package-archive",
                    size=len(APK_BYTES),
                )
            )

    asyncio.run(run())
    yield
    asyncio.run(run())
    # 官方概念：yield fixture 在测试结束后回到这里；当前实现：两次调用分别清理并重新播种，最后清空


def test_apk_is_served_from_database(client: TestClient) -> None:
    """APK 下载走数据库 bytea，没有任何外部 Supabase 回源。"""
    response = client.get("/api/v1/app/apk", headers=HEADERS)
    assert response.status_code == 200, response.text
    assert response.content == APK_BYTES
    assert response.headers["content-type"].startswith(
        "application/vnd.android.package-archive"
    )
    assert response.headers["content-length"] == str(len(APK_BYTES))
    # 官方概念：响应头断言验证下载语义；当前实现：客户端依赖这些头调起系统安装器


def test_public_version_still_works_without_header(client: TestClient) -> None:
    """只验证不传 header 也不会 500；真实 prod 断言由 smoke_prod.py 覆盖。"""
    response = client.get("/api/v1/app/version")
    assert response.status_code in (200, 404)
    # 官方概念：测试环境不写版本记录，404 属预期；当前实现：关键是别再因空连接串/错误默认库报错
