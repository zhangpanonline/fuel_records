"""认证与版本接口测试：bcrypt 盐、JWT 防篡改、裸 detail 错误与免登录版本检查。"""

import asyncio  # 官方概念：标准库异步框架；当前实现：同步测试里跑清理协程
import uuid  # 官方概念：标准库 UUID；当前实现：唯一用户名
from datetime import datetime, timezone  # 官方概念：标准库时间；当前实现：构造 alg=none 的 payload

import jwt  # 官方概念：PyJWT 可手工编码 token；当前实现：演示伪造 alg=none 被服务端拒绝
import pytest  # 官方概念：pytest 测试框架；当前实现：fixture 与断言
from fastapi.testclient import TestClient  # 官方概念：进程内 HTTP 客户端；当前实现：走完整中间件与异常链
from sqlalchemy import text  # 官方概念：原生 SQL；当前实现：插入/清理版本记录

from app.core.database import get_engine  # 当前实现：test 库引擎
from app.main import app  # 当前实现：装配后的应用
from fuel_core.config import web_settings  # 当前实现：JWT 密钥与算法
from fuel_core.security import hash_password, verify_password  # 当前实现：bcrypt 工具

HEADERS = {"X-Database": "test"}
# 官方概念：模块级请求头；当前实现：版本接口免 token，认证接口也不强制 DB header 之外的东西


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app, raise_server_exceptions=False)
    # 官方概念：raise_server_exceptions=False 让异常走 handler；当前实现：才能断言 401 的裸 detail


def _data(response):
    body = response.json()
    assert body["code"] == "0" and body["message"] == "success"
    return body["data"]


def _register(client: TestClient, username: str) -> dict:
    """注册用户并返回 token 响应。"""
    response = client.post(
        "/api/v1/auth/register",
        headers=HEADERS,
        json={"username": username, "password": "test-pass-123"},
    )
    assert response.status_code == 201, response.text
    return _data(response)


def test_register_login_and_me(client: TestClient) -> None:
    """注册即登录；/auth/me 返回 created_at 且不泄露哈希密码。"""
    username = f"auth-{uuid.uuid4().hex[:10]}"
    token = _register(client, username)
    assert token["access_token"] and token["token_type"] == "bearer"

    duplicate = client.post(
        "/api/v1/auth/register",
        headers=HEADERS,
        json={"username": username, "password": "test-pass-123"},
    )
    assert duplicate.status_code == 400 and "已被注册" in duplicate.json()["detail"]
    # 官方概念：唯一约束冲突在应用层先拦；当前实现：错误响应裸 {detail}

    me = _data(
        client.get(
            "/api/v1/auth/me",
            headers={**HEADERS, "Authorization": f"Bearer {token['access_token']}"},
        )
    )
    assert me["username"] == username
    assert "created_at" in me and "hashed_password" not in me
    # 官方概念：response_model 字段白名单；当前实现：补上前端 UserInfo 期望的 created_at

    logged = _data(
        client.post(
            "/api/v1/auth/login",
            headers=HEADERS,
            json={"username": username, "password": "test-pass-123"},
        )
    )
    assert logged["access_token"]
    # 官方概念：登录只校验密码并签发新 token；当前实现：与注册返回的 token 不必相同


def test_refresh_rotates_tokens(client: TestClient) -> None:
    """refresh token 换行 token 对；用 access token 当 refresh token 必须拒绝。"""
    username = f"refresh-{uuid.uuid4().hex[:10]}"
    tokens = _register(client, username)
    assert tokens["refresh_token"], "注册应返回 refresh_token"

    refreshed = _data(
        client.post(
            "/api/v1/auth/refresh",
            headers=HEADERS,
            json={"refresh_token": tokens["refresh_token"]},
        )
    )
    assert refreshed["access_token"] and refreshed["refresh_token"]
    # 新 access token 能访问 /me
    me = _data(
        client.get(
            "/api/v1/auth/me",
            headers={**HEADERS, "Authorization": f"Bearer {refreshed['access_token']}"},
        )
    )
    assert me["username"] == username

    # access token 不能当 refresh token 用（type 校验）
    wrong_type = client.post(
        "/api/v1/auth/refresh",
        headers=HEADERS,
        json={"refresh_token": tokens["access_token"]},
    )
    assert wrong_type.status_code == 401 and "不合法" in wrong_type.json()["detail"]

    # 伪造的 refresh token 也拒绝
    forged = client.post(
        "/api/v1/auth/refresh",
        headers=HEADERS,
        json={"refresh_token": tokens["refresh_token"][:-2] + "xx"},
    )
    assert forged.status_code == 401


def test_token_guards(client: TestClient) -> None:
    """错误密码、篡改 token 与 alg=none 都返回 401 裸 detail。"""
    username = f"guard-{uuid.uuid4().hex[:10]}"
    token = _register(client, username)["access_token"]

    wrong = client.post(
        "/api/v1/auth/login",
        headers=HEADERS,
        json={"username": username, "password": "wrong-password"},
    )
    assert wrong.status_code == 401 and wrong.json()["detail"]

    tampered = client.get(
        "/api/v1/auth/me",
        headers={**HEADERS, "Authorization": f"Bearer {token[:-2]}xx"},
    )
    assert tampered.status_code == 401
    # 官方概念：JWT payload 可读但签名不可伪造；当前实现：改一位即 InvalidTokenError → 401

    now = datetime.now(timezone.utc)
    alg_none = jwt.encode(
        {"sub": "1", "exp": now.timestamp() + 600, "iat": now, "type": "access"},
        key="",
        algorithm="none",
    )
    bypass = client.get(
        "/api/v1/auth/me",
        headers={**HEADERS, "Authorization": f"Bearer {alg_none}"},
    )
    assert bypass.status_code == 401
    # 官方概念：解码时 algorithms=[HS256] 白名单让 alg=none 直接失败；当前实现：知识点 20——算法必须锁死

    missing = client.get("/api/v1/auth/me", headers=HEADERS)
    assert missing.status_code == 401


def test_bcrypt_salting() -> None:
    """同一密码两次哈希不同，但都能验证通过。"""
    first = hash_password("same-password")
    second = hash_password("same-password")
    assert first != second
    assert verify_password("same-password", first)
    assert verify_password("same-password", second)
    assert not verify_password("other-password", first)
    # 官方概念：盐随机且嵌在哈希串里；当前实现：知识点 19——相同密码不同哈希，彩虹表无法批量命中


def test_app_version_is_public(client: TestClient) -> None:
    """版本接口无需 token；按 version_code 取最新一条。"""
    async def seed() -> None:
        engine = get_engine("test")
        async with engine.begin() as connection:
            await connection.execute(text("delete from app_versions"))
            await connection.execute(
                text(
                    "insert into app_versions(version_code,version_name,apk_url,release_notes) "
                    "values (10108,'1.1.8','/api/v1/app/apk','latest'), "
                    "(10109,'1.1.9','/api/v1/app/apk','newer')"
                )
            )

    asyncio.run(seed())
    try:
        response = client.get("/api/v1/app/version", headers=HEADERS)
        assert response.status_code == 200, response.text
        version = _data(response)
        assert version["version_code"] == 10109
        assert version["version_name"] == "1.1.9"
        assert version["release_notes"] == "newer"
        assert "created_at" in version
        # 官方概念：GET 无 Authorization 头也能访问；当前实现：更新检查先于登录执行
    finally:
        async def clean() -> None:
            engine = get_engine("test")
            async with engine.begin() as connection:
                await connection.execute(text("delete from app_versions"))
        asyncio.run(clean())


def test_web_settings_jwt_config() -> None:
    """JWT 配置必须锁算法且密钥足够长。"""
    assert web_settings.jwt_algorithm == "HS256"
    assert len(web_settings.jwt_secret) >= 32
    # 官方概念：配置项是运行时行为的一部分；当前实现：防止默认弱密钥/弱算法被带上生产
