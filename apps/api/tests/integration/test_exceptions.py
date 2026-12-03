"""异常统一处理端到端测试：验证响应体为裸 {detail} 且 500 不泄露细节。"""

import pytest
from fastapi.testclient import TestClient
from app.main import create_app

from app.exception import ConflictException, NotFoundException

#@pytest.fixture 标记一个"测试前自动执行、返回值自动注入同名参数"的准备函数
@pytest.fixture
def client() -> TestClient:
    """构建一个挂了测试路由的 client：路由故意抛异常，用于验证 handler。"""
    # 官方概念：pytest.fixture 是可复用的测试准备函数；每个测试函数声明它就会自动调用
    # 当前实现：建一个最小 FastAPI app，注册测试路由，再包成 TestClient 返回

    app = create_app()

    # 官方概念：路由函数抛出的异常会被 FastAPI 的 exception handler 接管
    # 当前实现：三条测试路由分别抛"业务404""业务400""未预期500"，覆盖三类分流
    @app.get("/boom/not-found")
    def raise_not_found() -> None:
        raise NotFoundException("分类不存在")

    @app.get("/boom/conflict")
    def raise_conflict() -> None:
        raise ConflictException("请先删除子分类")

    @app.get("/boom/unexpected")
    def raise_unexpected() -> None:
        raise ValueError("数据库密码是 secret123")

    # 官方概念：TestClient 默认 raise_server_exceptions=True，会把服务端异常直接 re-raise 给测试代码
    # 当前实现：设 False 让异常走完整 ASGI 链、被 handler 转成响应，才能断言 {detail}；仅影响测试环境
    return TestClient(app, raise_server_exceptions=False)

def test_business_not_found_returns_detail(client: TestClient) -> None:
    """业务404：HTTP 404 + 响应体只有 detail。"""
    # 当前实现：打测试路由，验证状态码和裸 {detail} 结构（不套信封、不带业务码）
    response = client.get("/boom/not-found")
    assert response.status_code == 404
    assert response.json() == {"detail": "分类不存在"}

def test_conflict_returns_specified_message(client: TestClient) -> None:
    """资源冲突：契约要求的指定文案原样返回（对应"有子节点不能删"）。"""
    # 当前实现：验证 400 + 契约文案"请先删除子分类"，前端会直接展示这个文案
    response = client.get("/boom/conflict")
    assert response.status_code == 400
    assert response.json() == {"detail": "请先删除子分类"}


def test_unexpected_error_hides_internal_detail(client: TestClient) -> None:
    """未预期异常：500 只回固定消息，不泄露内部异常细节。"""
    # 官方概念：这是知识点 15 的核心验收——敏感信息只进日志、不进响应
    # 当前实现：断言响应体是固定消息，且不含内部异常文本 secret123
    response = client.get("/boom/unexpected")
    assert response.status_code == 500
    body = response.json()
    assert body == {"detail": "服务器内部错误"}
    assert "secret123" not in str(body)