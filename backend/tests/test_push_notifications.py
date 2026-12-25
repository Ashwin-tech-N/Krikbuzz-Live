from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.notification import MatchNotificationPreference, PushSubscription
from app.models.user import User, UserRole
from app.services.match_service import DeliveryInput, create_match, ensure_demo_match, record_delivery
from app.services.notification_service import (
    ExpiredSubscriptionError,
    dispatch_wicket_notifications_sync,
    get_push_provider,
)


class _StubPushProvider:
    """Mock push delivery provider capturing sent payloads without network calls."""

    def __init__(self, *, expire_endpoints: set[str] | None = None, fail: bool = False) -> None:
        self.sent: list[tuple[str, dict[str, Any]]] = []
        self.expire_endpoints = expire_endpoints or set()
        self.fail = fail

    def send(self, subscription: PushSubscription, payload: dict[str, Any]) -> None:
        if subscription.endpoint in self.expire_endpoints:
            raise ExpiredSubscriptionError("410 Gone")
        if self.fail:
            raise RuntimeError("Push service unreachable")
        self.sent.append((subscription.endpoint, payload))


def _create_user_and_token(
    client: TestClient,
    db_session: Session,
    *,
    email: str,
    role: UserRole = UserRole.FAN,
) -> tuple[User, str]:
    user = User(
        name="Push Fan",
        email=email,
        password_hash=hash_password("StrongPassword123!"),
        role=role,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert res.status_code == 200
    return user, res.json()["token"]


def test_subscription_creation_dedup_status_and_removal(
    client: TestClient, db_session: Session
) -> None:
    """Subscribe, prevent duplicate endpoint rows, check status, and unsubscribe."""
    ensure_demo_match(db_session)
    _, token = _create_user_and_token(client, db_session, email="push1@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Unauthenticated rejected
    assert client.get("/api/notifications/status").status_code == 401

    sub_payload = {
        "endpoint": "https://push.example.com/sub/abc123",
        "keys": {"p256dh": "key_p256dh", "auth": "key_auth"},
        "match_ids": ["demo"],
    }
    res1 = client.post("/api/notifications/subscribe", headers=headers, json=sub_payload)
    assert res1.status_code == 201

    # Duplicate endpoint updates in place instead of inserting a second row
    res2 = client.post("/api/notifications/subscribe", headers=headers, json=sub_payload)
    assert res2.status_code == 201
    assert db_session.query(PushSubscription).count() == 1

    status_res = client.get("/api/notifications/status", headers=headers)
    assert status_res.status_code == 200
    assert status_res.json()["enabled"] is True
    assert status_res.json()["subscription_count"] == 1
    assert status_res.json()["preferences"][0]["enabled"] is True

    unsub = client.post(
        "/api/notifications/unsubscribe",
        headers=headers,
        json={"endpoint": "https://push.example.com/sub/abc123"},
    )
    assert unsub.status_code == 200
    assert unsub.json()["removed"] == 1
    assert db_session.query(PushSubscription).count() == 0


def test_test_notification_and_expired_subscription_cleanup(
    client: TestClient, db_session: Session
) -> None:
    """POST /api/notifications/test sends push and cleans up 404/410 expired subscriptions."""
    ensure_demo_match(db_session)
    _, token = _create_user_and_token(client, db_session, email="push_test@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    client.post(
        "/api/notifications/subscribe",
        headers=headers,
        json={
            "endpoint": "https://push.example.com/sub/valid",
            "keys": {"p256dh": "p1", "auth": "a1"},
            "match_ids": ["demo"],
        },
    )
    client.post(
        "/api/notifications/subscribe",
        headers=headers,
        json={
            "endpoint": "https://push.example.com/sub/expired",
            "keys": {"p256dh": "p2", "auth": "a2"},
            "match_ids": ["demo"],
        },
    )

    stub = _StubPushProvider(expire_endpoints={"https://push.example.com/sub/expired"})
    client.app.dependency_overrides[get_push_provider] = lambda: stub

    res = client.post("/api/notifications/test", headers=headers)
    assert res.status_code == 200
    assert res.json()["sent"] == 1
    assert res.json()["removed_expired"] == 1
    assert db_session.query(PushSubscription).count() == 1


def test_wicket_notification_ordinary_ball_dedup_and_match_prefs(
    client: TestClient, db_session: Session
) -> None:
    """Notifies only on wickets, only opted-in match subscribers, and never duplicates."""
    demo = ensure_demo_match(db_session)
    other = create_match(
        db_session, match_id="other-match", name="ENG vs SA", team_a="ENG", team_b="SA"
    )

    _, t_demo = _create_user_and_token(client, db_session, email="fan_demo@example.com")
    _, t_other = _create_user_and_token(client, db_session, email="fan_other@example.com")

    client.post(
        "/api/notifications/subscribe",
        headers={"Authorization": f"Bearer {t_demo}"},
        json={
            "endpoint": "https://push.example.com/sub/demo_fan",
            "keys": {"p256dh": "p1", "auth": "a1"},
            "match_ids": ["demo"],
        },
    )
    client.post(
        "/api/notifications/subscribe",
        headers={"Authorization": f"Bearer {t_other}"},
        json={
            "endpoint": "https://push.example.com/sub/other_fan",
            "keys": {"p256dh": "p2", "auth": "a2"},
            "match_ids": ["other-match"],
        },
    )

    # 1. Ordinary delivery -> NO notification
    ordinary_ball, _ = record_delivery(
        db_session,
        demo,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=4, commentary="4!"),
    )
    stub = _StubPushProvider()
    assert dispatch_wicket_notifications_sync(db_session, ball_id=ordinary_ball.id, provider=stub) == 0
    assert len(stub.sent) == 0

    # 2. Wicket delivery in demo -> notifies ONLY demo_fan, NOT other_fan
    wicket_ball, _ = record_delivery(
        db_session,
        demo,
        DeliveryInput(
            batter="R. Sharma",
            bowler="M. Starc",
            runs_batter=0,
            wicket=True,
            wicket_type="bowled",
            commentary="Bowled!",
        ),
    )
    sent_count = dispatch_wicket_notifications_sync(
        db_session, ball_id=wicket_ball.id, provider=stub
    )
    assert sent_count == 1
    assert len(stub.sent) == 1
    endpoint, payload = stub.sent[0]
    assert endpoint == "https://push.example.com/sub/demo_fan"
    assert payload["title"] == "WICKET! – Krikbuzz Live"
    assert "R. Sharma" in payload["body"]
    assert payload["match_id"] == "demo"
    assert payload["score"] == "4/1"

    # 3. Duplicate dispatch for same (match_id, seq) -> 0 sent
    dup_count = dispatch_wicket_notifications_sync(
        db_session, ball_id=wicket_ball.id, provider=stub
    )
    assert dup_count == 0
    assert len(stub.sent) == 1

    # 4. Disable match preference -> future wickets in other-match do not notify
    pref_res = client.put(
        "/api/notifications/preferences/other-match",
        headers={"Authorization": f"Bearer {t_other}"},
        json={"enabled": False},
    )
    assert pref_res.status_code == 200
    assert pref_res.json()["enabled"] is False

    other_wicket, _ = record_delivery(
        db_session,
        other,
        DeliveryInput(
            batter="J. Buttler",
            bowler="K. Rabada",
            runs_batter=0,
            wicket=True,
            wicket_type="caught",
            commentary="Out!",
        ),
    )
    assert (
        dispatch_wicket_notifications_sync(
            db_session, ball_id=other_wicket.id, provider=stub
        )
        == 0
    )


def test_delivery_failure_does_not_interrupt_scoring(db_session: Session) -> None:
    """Push delivery errors are caught safely without interrupting scoring."""
    demo = ensure_demo_match(db_session)
    user = User(
        name="Fail Fan",
        email="fail_push@example.com",
        password_hash=hash_password("StrongPassword123!"),
        role=UserRole.FAN,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    db_session.add(
        PushSubscription(
            user_id=user.id,
            endpoint="https://push.example.com/sub/fail",
            p256dh="p",
            auth="a",
        )
    )
    db_session.add(
        MatchNotificationPreference(user_id=user.id, match_id="demo", enabled=True)
    )
    db_session.commit()

    wicket_ball, score = record_delivery(
        db_session,
        demo,
        DeliveryInput(
            batter="V. Kohli",
            bowler="M. Starc",
            runs_batter=0,
            wicket=True,
            wicket_type="lbw",
            commentary="LBW!",
        ),
    )

    failing_provider = _StubPushProvider(fail=True)
    sent = dispatch_wicket_notifications_sync(
        db_session, ball_id=wicket_ball.id, provider=failing_provider
    )
    assert sent == 0
    assert score.wickets == 1
