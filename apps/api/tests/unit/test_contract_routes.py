"""契约路由清单测试：保证 23 个契约接口 + APK 下载代理全部挂进 ASGI 应用。"""

from app.main import app
# 官方概念：从装配层拿真实应用；当前实现：测试的是路由注册结果而非某个 router 对象


EXPECTED = {
    ("post", "/api/v1/auth/login"),
    ("post", "/api/v1/auth/register"),
    ("post", "/api/v1/auth/refresh"),
    ("get", "/api/v1/auth/me"),
    ("get", "/api/v1/vehicles/"),
    ("post", "/api/v1/vehicles/"),
    ("get", "/api/v1/records/"),
    ("post", "/api/v1/records/"),
    ("put", "/api/v1/records/{record_id}"),
    ("delete", "/api/v1/records/{record_id}"),
    ("get", "/api/v1/stats/summary"),
    ("get", "/api/v1/stats/timeline"),
    ("get", "/api/v1/stats/monthly"),
    ("get", "/api/v1/expenses/"),
    ("post", "/api/v1/expenses/"),
    ("put", "/api/v1/expenses/{expense_id}"),
    ("delete", "/api/v1/expenses/{expense_id}"),
    ("get", "/api/v1/expenses/multi_summary"),
    ("get", "/api/v1/expenses/categories"),
    ("post", "/api/v1/expenses/categories"),
    ("put", "/api/v1/expenses/categories/{category_id}"),
    ("delete", "/api/v1/expenses/categories/{category_id}"),
    ("get", "/api/v1/expenses/stats"),
    ("get", "/api/v1/app/version"),
    ("get", "/api/v1/app/apk"),
}
# 官方概念：集合推导与比较；当前实现：与 SPEC/FRONTEND_API_CONTRACT.md 的 23 接口逐条对应


def test_all_contract_routes_registered() -> None:
    """OpenAPI 路径集合覆盖契约全部接口。"""
    schema = app.openapi()
    actual = {
        (method, path)
        for path, methods in schema["paths"].items()
        for method in methods
        if method in {"get", "post", "put", "delete"}
    }
    missing = EXPECTED - actual
    assert not missing, f"缺少契约接口: {sorted(missing)}"
    assert len(EXPECTED) == 25
    # 官方概念：set 差集快速找缺失；当前实现：防止后续重构漏挂路由
