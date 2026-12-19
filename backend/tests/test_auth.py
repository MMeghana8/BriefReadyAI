from datetime import datetime, timedelta, timezone
import sqlite3

from app.core.config import get_settings
from app.services.auth import get_auth_store


def test_protected_routes_reject_unauthenticated_requests(anon_client):
    assert anon_client.get("/api/auth/me").status_code == 401
    assert (
        anon_client.post(
            "/api/analyze",
            json={"project_name": "Test", "raw_request": "Build a website with login."},
        ).status_code
        == 401
    )
    assert (
        anon_client.post(
            "/api/verify-evidence",
            json={
                "original_text": "Build login.",
                "items": [{"id": "REQ-1", "evidence": "login", "status": "confirmed"}],
            },
        ).status_code
        == 401
    )
    assert anon_client.get("/api/evaluation").status_code == 401

    # Public routes remain accessible
    assert anon_client.get("/api/health").status_code == 200
    assert anon_client.get("/api/config").status_code == 200


def test_admin_account_seeded_idempotently_with_hashed_password(anon_client):
    settings = get_settings()
    store = get_auth_store(settings)
    # Seed multiple times; must not duplicate rows
    store.seed_demo_user(settings)
    store.seed_demo_user(settings)

    with sqlite3.connect(str(store.db_path)) as conn:
        rows = conn.execute(
            "SELECT email, password_hash, password_salt FROM users WHERE email = ?",
            ("admin@briefready.ai",),
        ).fetchall()

    assert len(rows) == 1
    assert rows[0][1] != "BriefReady@Admin2026"
    assert len(rows[0][1]) == 64  # SHA-256 hex digest


def test_login_success_session_me_and_logout_flow(anon_client):
    login_resp = anon_client.post(
        "/api/auth/login",
        json={"email": "admin@briefready.ai", "password": "BriefReady@Admin2026"},
    )
    assert login_resp.status_code == 200
    body = login_resp.json()
    assert body["authenticated"] is True
    assert body["user"]["email"] == "admin@briefready.ai"
    assert body["user"]["display_name"] == "Admin Account"
    assert "briefready_session" in login_resp.cookies

    # /api/auth/me works with cookie
    me_resp = anon_client.get("/api/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["authenticated"] is True
    assert me_resp.json()["user"]["email"] == "admin@briefready.ai"

    # Protected endpoint accessible once logged in
    verify_resp = anon_client.post(
        "/api/verify-evidence",
        json={
            "original_text": "Build user login.",
            "items": [{"id": "REQ-1", "evidence": "user login", "status": "confirmed"}],
        },
    )
    assert verify_resp.status_code == 200

    # Logout revokes session and blocks subsequent protected calls
    logout_resp = anon_client.post("/api/auth/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json()["authenticated"] is False

    assert anon_client.get("/api/auth/me").status_code == 401
    assert (
        anon_client.post(
            "/api/verify-evidence",
            json={
                "original_text": "Build user login.",
                "items": [{"id": "REQ-1", "evidence": "user login", "status": "confirmed"}],
            },
        ).status_code
        == 401
    )


def test_invalid_credentials_and_empty_inputs_rejected(anon_client):
    bad_pw = anon_client.post(
        "/api/auth/login",
        json={"email": "admin@briefready.ai", "password": "WrongPassword123"},
    )
    assert bad_pw.status_code == 401

    bad_email = anon_client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "BriefReady@Admin2026"},
    )
    assert bad_email.status_code == 401

    empty_fields = anon_client.post(
        "/api/auth/login",
        json={"email": "", "password": ""},
    )
    assert empty_fields.status_code == 422


def test_expired_session_is_rejected(anon_client):
    assert (
        anon_client.post(
            "/api/auth/login",
            json={"email": "admin@briefready.ai", "password": "BriefReady@Admin2026"},
        ).status_code
        == 200
    )

    store = get_auth_store(get_settings())
    past = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    with sqlite3.connect(str(store.db_path)) as conn:
        conn.execute("UPDATE sessions SET expires_at = ?", (past,))
        conn.commit()

    me_resp = anon_client.get("/api/auth/me")
    assert me_resp.status_code == 401


def test_reset_admin_password_rotates_hash_and_revokes_old_sessions(anon_client):
    assert (
        anon_client.post(
            "/api/auth/login",
            json={"email": "admin@briefready.ai", "password": "BriefReady@Admin2026"},
        ).status_code
        == 200
    )
    store = get_auth_store(get_settings())
    assert store.reset_user_password("admin@briefready.ai", "RotatedAdmin#2026") is True

    # Old session revoked
    assert anon_client.get("/api/auth/me").status_code == 401
    # Old password fails
    assert (
        anon_client.post(
            "/api/auth/login",
            json={"email": "admin@briefready.ai", "password": "BriefReady@Admin2026"},
        ).status_code
        == 401
    )
    # New password succeeds
    assert (
        anon_client.post(
            "/api/auth/login",
            json={"email": "admin@briefready.ai", "password": "RotatedAdmin#2026"},
        ).status_code
        == 200
    )
