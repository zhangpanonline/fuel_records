"""响应信封端到端测试：验证成功套信封、错误/非api/特殊场景放行。"""

import pytest
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

from app.exception import NotFoundException
from app.main import create_app


@pytest.fixture
def client() -> TestClient:
    """构建带测试路由的 client；raise_server_exceptions=False 让异常走完整 handler 链。"""
    # 官方概念：pytest.fixture 是"测试前自动执行、返回值按参数名注入"的准备函数
    # 当前实现：建真实 app（含中间件链），挂三条 /api/v1 测试路由，再包成 TestClient
    app = create_app()

    @app.get("/api/v1/ok")
    def ok() -> dict[str, str]:
        return {"pong": "ok"}

    @app.get("/api/v1/fail")
    def fail() -> None:
        raise NotFoundException("分类不存在")

    @app.delete("/api/v1/no-content", status_code=204)
    def no_content() -> None:
        return None

    @app.get("/api/v1/stream")
    def stream() -> StreamingResponse:
        # 官方概念：StreamingResponse 用迭代器分块返回，常用于大文件/二进制下载
        # 当前实现：用一段非 UTF-8 字节模拟 APK，验证信封中间件不会尝试 json.loads
        return StreamingResponse(iter([b"\x50\x4b\x03\x04"]), media_type="application/octet-stream")

    @app.get("/api/v1/app/version")
    def version() -> dict[str, object]:
        # 官方概念：路由返回普通 dict，由中间件统一加工成响应
        # 当前实现：复刻真实版本接口的裸字段，验证平铺逻辑对两代客户端都生效
        return {
            "version_code": 20000,
            "version_name": "2.0.0",
            "apk_url": "/api/v1/app/apk",
            "release_notes": "v2 模块化单体重构首发",
        }

    # 官方概念：raise_server_exceptions=False 让服务端异常转成 HTTP 响应而非 re-raise 给测试
    # 当前实现：这样才能断言错误响应体的 {detail} 结构
    return TestClient(app, raise_server_exceptions=False)


def test_success_is_wrapped(client: TestClient) -> None:
    """成功响应：套信封，data 里是原始业务数据。"""
    # 当前实现：验证 code/data/message 三字段齐全，data 为原始 dict
    response = client.get("/api/v1/ok")
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"code", "data", "message"}
    assert body["code"] == "0"
    assert body["message"] == "success"
    assert body["data"] == {"pong": "ok"}


def test_error_stays_bare_detail(client: TestClient) -> None:
    """错误响应：exception_handled 标记让其放行，保持裸 {detail}。"""
    # 当前实现：验证错误响应没有被错误地套信封
    response = client.get("/api/v1/fail")
    assert response.status_code == 404
    assert response.json() == {"detail": "分类不存在"}


def test_non_api_path_is_untouched(client: TestClient) -> None:
    """非 /api/ 路径：/health 保持裸结构，不套信封。"""
    # 当前实现：元信息接口不在信封范围内
    response = client.get("/health")
    assert response.status_code == 200
    assert "status" in response.json()
    assert set(response.json()) != {"code", "data", "message"}


def test_no_content_is_untouched(client: TestClient) -> None:
    """204 无 body 状态码：放行，不被包成信封。"""
    # 当前实现：204 没有响应体，强行包信封会违反 HTTP 规范
    response = client.delete("/api/v1/no-content")
    assert response.status_code == 204
    assert response.content == b""


def test_streaming_response_is_untouched(client: TestClient) -> None:
    """流式二进制响应：放行，不被 json.loads 破坏（APK 下载依赖此规则）。"""
    # 当前实现：直接断言原始字节，信封中间件若介入会先崩溃再返回 500
    response = client.get("/api/v1/stream")
    assert response.status_code == 200
    assert response.content == b"\x50\x4b\x03\x04"


def test_version_response_has_both_envelope_and_flat_fields(client: TestClient) -> None:
    """版本接口双兼容：信封内有一份，顶层再平铺一份，覆盖新旧两代客户端。"""
    # 官方概念：一个响应体同时满足两种解析约定，属于向后兼容的宽进策略
    # 当前实现：旧 v1.1.9/1.1.10 原生 fetch 读 body["version_code"]；
    #          新 v2 axios 拦截器检测三字段后拆 body["data"] 再读 version_code
    response = client.get("/api/v1/app/version")
    assert response.status_code == 200
    body = response.json()

    # 新客户端视角：信封结构完整，data 里是裸版本对象
    assert body["code"] == "0"
    assert body["message"] == "success"
    assert body["data"]["version_code"] == 20000
    assert body["data"]["version_name"] == "2.0.0"

    # 旧客户端视角：顶层裸字段直接可读，等价无信封时代的数据
    assert body["version_code"] == 20000
    assert body["version_name"] == "2.0.0"
    assert body["apk_url"] == "/api/v1/app/apk"

    # 官方概念：集合的 ⊆ 子集关系用 issubset 判断；相比相等断言，只校验必备字段、容忍额外元数据
    # 当前实现：顶层必须含信封三字段 + 旧客户端要读的三个裸字段，其他字段（如 created_at）不影响兼容
    assert {"code", "data", "message", "version_code", "version_name", "apk_url"} <= set(body)
