import os
import pytest
from fastapi.testclient import TestClient

os.environ["APP_ENV"] = "test"
os.environ["GEMINI_API_KEY"] = "test-placeholder-key-for-mocked-suite"
os.environ["AUTH_SESSION_SECRET"] = "test-session-signing-secret-only"

from app.core.config import get_settings
from app.main import create_app
from app.services.auth import reset_auth_store_cache


@pytest.fixture(autouse=True)
def isolated_auth_db(tmp_path):
    os.environ["AUTH_DB_PATH"] = str(tmp_path / "test_auth.db")
    get_settings.cache_clear()
    reset_auth_store_cache()
    yield
    get_settings.cache_clear()
    reset_auth_store_cache()


@pytest.fixture
def anon_client() -> TestClient:
    app = create_app()
    with TestClient(app) as tc:
        yield tc


@pytest.fixture
def client(anon_client: TestClient) -> TestClient:
    resp = anon_client.post(
        "/api/auth/login",
        json={"email": "admin@briefready.ai", "password": "BriefReady@Admin2026"},
    )
    assert resp.status_code == 200
    return anon_client
