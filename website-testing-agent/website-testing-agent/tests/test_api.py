from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"


def test_scan_request_validation() -> None:
    response = client.post("/api/scan", json={"url": "not-a-url"})
    assert response.status_code == 422


def test_database_test_run_creation() -> None:
    response = client.post("/api/plan", json={"instruction": "click login", "url": "https://example.com"})
    assert response.status_code == 200
    assert "steps" in response.json()
