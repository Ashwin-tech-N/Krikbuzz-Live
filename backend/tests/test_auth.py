from datetime import timedelta

import jwt
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.models.user import User, UserRole


def test_signup_success(client: TestClient) -> None:
    """1. Successful signup creates a Fan user and returns a valid JWT."""
    response = client.post(
        "/api/auth/signup",
        json={
            "name": "Rohan Verma",
            "email": "rohan@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert response.status_code == 201
    data = response.json()

    assert "token" in data and isinstance(data["token"], str)
    user = data["user"]
    assert isinstance(user["id"], int)
    assert user["name"] == "Rohan Verma"
    assert user["email"] == "rohan@example.com"
    assert user["role"] == "fan"
    assert "password_hash" not in user
    assert "password" not in user

    # Verify JWT claims
    settings = get_settings()
    claims = jwt.decode(
        data["token"],
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )
    assert claims["sub"] == str(user["id"])
    assert claims["role"] == "fan"
    assert "iat" in claims
    assert "exp" in claims


def test_signup_duplicate_email_rejected(client: TestClient) -> None:
    """2. Duplicate email registration is rejected with 409 Conflict."""
    payload = {
        "name": "Rohan Verma",
        "email": "rohan@example.com",
        "password": "StrongPassword123!",
    }
    first = client.post("/api/auth/signup", json=payload)
    assert first.status_code == 201

    duplicate = client.post(
        "/api/auth/signup",
        json={
            "name": "Another User",
            "email": "ROHAN@example.com",
            "password": "AnotherPassword123!",
        },
    )
    assert duplicate.status_code == 409


def test_login_success(client: TestClient) -> None:
    """3. Successful login returns a signed JWT and user profile without password_hash."""
    client.post(
        "/api/auth/signup",
        json={
            "name": "Ananya Iyer",
            "email": "ananya@example.com",
            "password": "CricketFan2026!",
        },
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "ananya@example.com",
            "password": "CricketFan2026!",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert "token" in data and len(data["token"]) > 20
    assert data["user"]["email"] == "ananya@example.com"
    assert data["user"]["name"] == "Ananya Iyer"
    assert data["user"]["role"] == "fan"
    assert "password_hash" not in data["user"]


def test_login_incorrect_password_rejected(client: TestClient) -> None:
    """4. Incorrect password or unknown email is rejected with 401 Unauthorized."""
    client.post(
        "/api/auth/signup",
        json={
            "name": "Ananya Iyer",
            "email": "ananya@example.com",
            "password": "CricketFan2026!",
        },
    )

    wrong_pw = client.post(
        "/api/auth/login",
        json={"email": "ananya@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401

    unknown_email = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "CricketFan2026!"},
    )
    assert unknown_email.status_code == 401


def test_protected_endpoints_with_valid_token(
    client: TestClient, db_session
) -> None:
    """5. Authenticated user can access /api/auth/me and Fan-protected endpoints."""
    from app.services.match_service import ensure_demo_match

    ensure_demo_match(db_session)
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Virat Fan",
            "email": "virat.fan@example.com",
            "password": "ValidPassword123!",
        },
    )
    token = signup_res.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "virat.fan@example.com"

    matches_res = client.get("/api/matches", headers=headers)
    assert matches_res.status_code == 200

    pred_res = client.post(
        "/api/predictions",
        headers=headers,
        json={"match_id": "ind-aus-3rd-t20", "over_number": 17, "bucket": "6-10"},
    )
    assert pred_res.status_code == 200
    assert pred_res.json()["status"] == "locked"

    chat_res = client.post(
        "/api/chat/ind-aus-3rd-t20",
        headers=headers,
        json={"text": "What a yorker!"},
    )
    assert chat_res.status_code == 200

    ask_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "What is the required run rate?"},
    )
    assert ask_res.status_code == 200
    assert ask_res.json()["source"] == "live_match_data"


def test_missing_or_invalid_token_rejected(client: TestClient) -> None:
    """6. Missing, malformed, or tampered tokens are rejected with 401 Unauthorized."""
    # Missing Authorization header
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/matches").status_code == 401

    # Malformed token
    assert (
        client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"}).status_code
        == 401
    )

    # Wrong signature secret
    forged_token = jwt.encode(
        {"sub": "1", "role": "fan", "iat": 1700000000, "exp": 9999999999},
        "wrong-secret-key-at-least-32-chars",
        algorithm="HS256",
    )
    assert (
        client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {forged_token}"},
        ).status_code
        == 401
    )


def test_expired_token_rejected(client: TestClient) -> None:
    """7. Expired JWT tokens are rejected with 401 Unauthorized."""
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Expired Tester",
            "email": "expired@example.com",
            "password": "StrongPassword123!",
        },
    )
    user_id = signup_res.json()["user"]["id"]

    expired_token = create_access_token(
        user_id=user_id,
        role="fan",
        expires_delta=timedelta(minutes=-5),
    )

    res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert res.status_code == 401
    assert "expired" in res.json()["detail"].lower()


def test_fan_cannot_access_admin_endpoints(client: TestClient) -> None:
    """8. Fan role receives 403 Forbidden on Admin-only endpoints."""
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Regular Fan",
            "email": "fan@example.com",
            "password": "StrongPassword123!",
        },
    )
    fan_token = signup_res.json()["token"]
    headers = {"Authorization": f"Bearer {fan_token}"}

    sim_res = client.post(
        "/api/admin/simulator/trigger",
        headers=headers,
        json={"match_id": "ind-aus-3rd-t20", "deliveries": 1},
    )
    assert sim_res.status_code == 403

    ops_res = client.get("/api/admin/operations", headers=headers)
    assert ops_res.status_code == 403


def test_admin_can_access_admin_endpoints(
    client: TestClient,
    db_session: Session,
) -> None:
    """9. Admin role can access Admin-only simulator and operations endpoints."""
    admin_user = User(
        name="Match Ops Admin",
        email="admin@krikbuzz.live",
        password_hash=hash_password("AdminSecret123!"),
        role=UserRole.ADMIN,
    )
    db_session.add(admin_user)
    db_session.commit()
    db_session.refresh(admin_user)

    login_res = client.post(
        "/api/auth/login",
        json={"email": "admin@krikbuzz.live", "password": "AdminSecret123!"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["role"] == "admin"

    admin_token = login_res.json()["token"]
    headers = {"Authorization": f"Bearer {admin_token}"}

    sim_res = client.post(
        "/api/admin/simulator/trigger",
        headers=headers,
        json={"match_id": "ind-aus-3rd-t20", "deliveries": 2},
    )
    assert sim_res.status_code == 200
    assert sim_res.json()["status"] == "triggered"
    assert sim_res.json()["triggered_by"]["role"] == "admin"

    ops_res = client.get("/api/admin/operations", headers=headers)
    assert ops_res.status_code == 200
    assert ops_res.json()["status"] == "operational"


def test_public_signup_cannot_create_admin_account(client: TestClient) -> None:
    """10. Sending role='admin' during public signup is ignored; user is created as 'fan'."""
    res = client.post(
        "/api/auth/signup",
        json={
            "name": "Privilege Escalator",
            "email": "escalator@example.com",
            "password": "StrongPassword123!",
            "role": "admin",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["role"] == "fan"

    # Confirm the issued token is also rejected on admin endpoints
    sim_res = client.post(
        "/api/admin/simulator/trigger",
        headers={"Authorization": f"Bearer {data['token']}"},
    )
    assert sim_res.status_code == 403


def test_signup_weak_password_rejected(client: TestClient) -> None:
    """11. Passwords shorter than 11 chars or missing essential character classes return 422."""
    # Too short (< 11 characters)
    short_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Short Pass",
            "email": "short@example.com",
            "password": "Abcdef12!",
        },
    )
    assert short_res.status_code == 422

    # >= 11 characters but missing special character & digit
    weak_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Weak Pass",
            "email": "weak@example.com",
            "password": "OnlyLettersHere",
        },
    )
    assert weak_res.status_code == 422

