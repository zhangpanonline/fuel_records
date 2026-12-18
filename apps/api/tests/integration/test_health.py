import pytest
from fastapi.testclient import TestClient

from app.main import create_app

@pytest.mark.smoke
def test_health() -> None:
    """健康检查返回 200，且四个字段齐全。"""
    client = TestClient(create_app())
    response = client.get("/health")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["version"] == "2.0.0"
    assert set(data["domains"]) == {"fuel", "expense", "okxgrid"}
    assert isinstance(data["pid"], int)
