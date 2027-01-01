from tests.conftest import create_inactive_user, login_as


def test_health_endpoint(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"


def test_login_logout_and_csrf_protection(client):
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["role"] == "admin"

    # Mutating cookie-authenticated call without CSRF header must fail with 403
    no_csrf = client.post("/api/v1/auth/logout")
    assert no_csrf.status_code == 403

    # Valid CSRF header succeeds and revokes session
    ok_logout = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
    assert ok_logout.status_code == 200

    # After logout, /auth/me must return 401
    after = client.get("/api/v1/auth/me")
    assert after.status_code == 401


def test_invalid_credentials_and_inactive_account(client, db_session):
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@mednexus.ai", "password": "WrongPassword!"},
    )
    assert bad.status_code == 401

    create_inactive_user(db_session)
    blocked = client.post(
        "/api/v1/auth/login",
        json={"email": "inactive@mednexus.ai", "password": "Inactive@123"},
    )
    assert blocked.status_code == 403


def test_forgot_and_reset_password_flow(client, db_session):
    from app.core.config import get_settings

    settings = get_settings()
    orig_env = settings.APP_ENV
    settings.APP_ENV = "development"
    try:
        forgot = client.post(
            "/api/v1/auth/forgot-password",
            json={"email": "doctor@mednexus.ai"},
        )
        assert forgot.status_code == 200
        token = forgot.json()["dev_reset_token"]
        assert token is not None

        reset = client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": token,
                "new_password": "NewDoctor@123",
                "confirm_password": "NewDoctor@123",
            },
        )
        assert reset.status_code == 200

        old_login = client.post(
            "/api/v1/auth/login",
            json={"email": "doctor@mednexus.ai", "password": "Doctor@123"},
        )
        assert old_login.status_code == 401

        new_login = client.post(
            "/api/v1/auth/login",
            json={"email": "doctor@mednexus.ai", "password": "NewDoctor@123"},
        )
        assert new_login.status_code == 200
    finally:
        settings.APP_ENV = orig_env
