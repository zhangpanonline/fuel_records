"""CORS 端到端测试：验证跨域 GET 拿到允许头、OPTIONS 预检被正确放行。

背景：v2 重构漏配 CORSMiddleware，Capacitor WebView 的跨域请求被浏览器拦截，
axios 统一报 "Network Error"（检查更新 / 登录都失败）。本文件锁住该回归。
"""

import pytest
from fastapi.testclient import TestClient
# 官方概念：pytest 是 Python 测试框架，fixture 用 @pytest.fixture 声明、按参数名注入
# 当前实现：TestClient 是 FastAPI 基于 httpx 的进程内 HTTP 客户端，无需真起服务即可测中间件链

from app.main import create_app
# 官方概念：create_app 是应用工厂函数，返回装配好中间件与路由的 FastAPI 实例
# 当前实现：用它建出与生产同构的 app，确保 CORS 中间件确实在注册链里


@pytest.fixture
def client() -> TestClient:
    """建一个带完整中间件链的进程内客户端。"""
    # 官方概念：fixture 是"测试前准备"，返回值注入到同名参数的测试函数
    # 当前实现：create_app() 装配了 CORS 等全部中间件，TestClient 负责发请求
    return TestClient(create_app())


def test_cross_origin_get_has_allow_origin(client: TestClient) -> None:
    """跨域 GET 响应必须带 Access-Control-Allow-Origin，否则浏览器拦截响应。"""
    # 官方概念：Origin 请求头声明"请求来自哪个源"，是浏览器跨域时自动附加的
    # 当前实现：模拟 Capacitor WebView（http://localhost）访问后端的场景
    response = client.get("/health", headers={"Origin": "http://localhost"})
    # 官方概念：断言响应头字段值；CORS 中间件放行后应回显来源源
    # 当前实现：allow_origins=["*"] + credentials=True 时 Starlette 回显具体 Origin
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost"
    assert response.headers.get("access-control-allow-credentials") == "true"


def test_preflight_options_is_allowed(client: TestClient) -> None:
    """OPTIONS 预检必须返回 2xx 并声明允许的方法/头，否则真实请求不会发出。"""
    # 官方概念：Access-Control-Request-Method / -Headers 是浏览器预检时声明"我要用的方法与头"
    # 当前实现：模拟前端带 Authorization + X-Database 自定义头发起请求前的预检
    response = client.options(
        "/api/v1/app/version",
        headers={
            "Origin": "http://localhost",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization,x-database",
        },
    )
    # 官方概念：预检成功由 CORS 中间件直接返回 200，不进入业务路由（业务只有 GET 会 405）
    # 当前实现：断言不再是 405，且回显允许的方法与头
    assert response.status_code == 200
    assert "GET" in response.headers.get("access-control-allow-methods", "")
    assert "authorization" in response.headers.get("access-control-allow-headers", "").lower()


def test_same_origin_without_header_still_works(client: TestClient) -> None:
    """不带 Origin 的普通请求不应被 CORS 中间件影响。"""
    # 官方概念：同源请求浏览器不加 Origin，CORS 中间件应原样放行
    # 当前实现：回归保护——加 CORS 不能破坏服务端内部调用 / curl 等无 Origin 场景
    response = client.get("/health")
    assert response.status_code == 200
