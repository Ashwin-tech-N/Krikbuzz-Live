from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.chat import ChatMessage
from app.models.user import User, UserRole
from app.realtime.manager import ws_manager
from app.services.match_service import create_match, ensure_demo_match
from app.services.moderation_service import (
    ModerationResult,
    ModerationService,
    get_moderation_service,
)


class _StubModerationProvider:
    """Deterministic mock AI moderation provider for automated tests."""

    def __init__(self, blocked_keywords: tuple[str, ...] = ("hate", "abuse", "threat")) -> None:
        self.blocked_keywords = blocked_keywords

    async def moderate(self, text: str) -> ModerationResult:
        lowered = text.lower()
        if any(word in lowered for word in self.blocked_keywords):
            return ModerationResult(allowed=False, reason="Abusive content")
        return ModerationResult(allowed=True, reason="Acceptable cricket discussion")


def _override_moderation(client: TestClient, provider) -> None:
    client.app.dependency_overrides[get_moderation_service] = lambda: ModerationService(provider)


def _create_user_and_token(
    client: TestClient,
    db_session: Session,
    *,
    name: str,
    email: str,
    role: UserRole = UserRole.FAN,
) -> tuple[User, str]:
    user = User(
        name=name,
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


def test_successful_message_submission_and_no_impersonation(
    client: TestClient, db_session: Session
) -> None:
    """Authenticated user can post a message; user_id cannot be spoofed."""
    ensure_demo_match(db_session)
    _override_moderation(client, _StubModerationProvider())
    user, token = _create_user_and_token(
        client, db_session, name="Rohan Fan", email="chat1@example.com"
    )

    res = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "  Great shot through the covers!  ", "user_id": 9999},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["match_id"] == "demo"
    assert data["sender"] == "Rohan Fan"
    assert data["text"] == "Great shot through the covers!"
    assert data["moderation_status"] == "approved"

    row = db_session.get(ChatMessage, data["id"])
    assert row is not None
    assert row.user_id == user.id


def test_empty_message_invalid_match_and_unauthenticated_rejected(
    client: TestClient, db_session: Session
) -> None:
    """Empty/whitespace text -> 422; unknown match -> 404; unauthenticated -> 401."""
    ensure_demo_match(db_session)
    _override_moderation(client, _StubModerationProvider())
    _, token = _create_user_and_token(
        client, db_session, name="Fan", email="chat2@example.com"
    )

    # Unauthenticated
    unauth = client.post("/api/matches/demo/chat", json={"text": "Hello"})
    assert unauth.status_code == 401

    # Empty & whitespace-only
    empty_res = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "   "},
    )
    assert empty_res.status_code == 422

    # Invalid match ID
    bad_match = client.post(
        "/api/matches/no-such-match/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "Hello!"},
    )
    assert bad_match.status_code == 404


def test_rate_limit_enforcement(client: TestClient, db_session: Session) -> None:
    """6th message within 10 seconds for the same user returns HTTP 429."""
    ensure_demo_match(db_session)
    _override_moderation(client, _StubModerationProvider())
    _, token = _create_user_and_token(
        client, db_session, name="Spammer", email="chat_rl@example.com"
    )

    for i in range(5):
        res = client.post(
            "/api/matches/demo/chat",
            headers={"Authorization": f"Bearer {token}"},
            json={"text": f"Message {i + 1}"},
        )
        assert res.status_code == 201

    sixth = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "Message 6"},
    )
    assert sixth.status_code == 429


def test_abusive_message_rejected_and_harmless_accepted(
    client: TestClient, db_session: Session
) -> None:
    """Abusive messages return 422 and are not persisted; harmless banter is accepted."""
    ensure_demo_match(db_session)
    _override_moderation(client, _StubModerationProvider())
    _, token = _create_user_and_token(
        client, db_session, name="Fan", email="chat_mod@example.com"
    )

    blocked = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "This is pure hate and abuse!"},
    )
    assert blocked.status_code == 422
    assert db_session.query(ChatMessage).count() == 0

    harmless = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "Terrible shot selection there, should have defended!"},
    )
    assert harmless.status_code == 201
    assert db_session.query(ChatMessage).count() == 1


def test_moderation_failure_fails_closed(
    client: TestClient, db_session: Session
) -> None:
    """Provider errors return 503 and never silently approve."""
    ensure_demo_match(db_session)
    _, token = _create_user_and_token(
        client, db_session, name="Fan", email="chat_timeout@example.com"
    )

    class _FailingModerationProvider:
        async def moderate(self, text: str) -> ModerationResult:
            raise RuntimeError("Moderation engine error")

    _override_moderation(client, _FailingModerationProvider())

    res = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "What a match!"},
    )
    assert res.status_code == 503
    assert db_session.query(ChatMessage).count() == 0


def test_match_specific_websocket_broadcast_and_disconnect_cleanup(
    client: TestClient, db_session: Session
) -> None:
    """Approved chat messages broadcast only to subscribers of that match; rejected do not."""
    ensure_demo_match(db_session)
    create_match(
        db_session,
        match_id="other-match",
        name="ENG vs SA",
        team_a="ENG",
        team_b="SA",
    )
    _override_moderation(client, _StubModerationProvider())
    _, token = _create_user_and_token(
        client, db_session, name="WS Chatter", email="chat_ws@example.com"
    )

    with client.websocket_connect(f"/ws?matchId=demo&since=0&token={token}") as ws_demo:
        with client.websocket_connect(
            f"/ws?matchId=other-match&since=0&token={token}"
        ) as ws_other:
            # Rejected message must NOT broadcast
            bad = client.post(
                "/api/matches/demo/chat",
                headers={"Authorization": f"Bearer {token}"},
                json={"text": "Direct threat message"},
            )
            assert bad.status_code == 422

            # Approved message broadcasts to ws_demo
            ok = client.post(
                "/api/matches/demo/chat",
                headers={"Authorization": f"Bearer {token}"},
                json={"text": "What a yorker!"},
            )
            assert ok.status_code == 201

            ev = ws_demo.receive_json()
            assert ev["type"] == "chat_message"
            assert ev["message"]["match_id"] == "demo"
            assert ev["message"]["sender"] == "WS Chatter"
            assert ev["message"]["text"] == "What a yorker!"
            assert "created_at" in ev["message"]

            # Verify other-match received nothing by sending a message to other-match
            # and confirming its first received event is for other-match
            ok_other = client.post(
                "/api/matches/other-match/chat",
                headers={"Authorization": f"Bearer {token}"},
                json={"text": "Hello from ENG vs SA!"},
            )
            assert ok_other.status_code == 201
            other_ev = ws_other.receive_json()
            assert other_ev["message"]["match_id"] == "other-match"
            assert other_ev["message"]["text"] == "Hello from ENG vs SA!"

    # After both clients disconnect, posting still succeeds without crashing
    assert ws_manager.subscriber_count("demo") == 0
    assert ws_manager.subscriber_count("other-match") == 0
    after_dc = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "Still works after disconnect!"},
    )
    assert after_dc.status_code == 201


def test_chat_history_pagination(client: TestClient, db_session: Session) -> None:
    """GET /api/matches/{id}/chat returns cursor-paginated history sorted by creation time."""
    ensure_demo_match(db_session)
    _override_moderation(client, _StubModerationProvider())
    _, token = _create_user_and_token(
        client, db_session, name="Paginated Fan", email="chat_page@example.com"
    )

    for i in range(5):
        res = client.post(
            "/api/matches/demo/chat",
            headers={"Authorization": f"Bearer {token}"},
            json={"text": f"Ball {i + 1} commentary"},
        )
        assert res.status_code == 201

    page1 = client.get("/api/matches/demo/chat?limit=2")
    assert page1.status_code == 200
    d1 = page1.json()
    assert len(d1["messages"]) == 2
    assert [m["text"] for m in d1["messages"]] == [
        "Ball 1 commentary",
        "Ball 2 commentary",
    ]
    assert d1["has_more"] is True
    assert d1["next_cursor"] == d1["messages"][-1]["id"]

    page2 = client.get(f"/api/matches/demo/chat?limit=2&cursor={d1['next_cursor']}")
    assert page2.status_code == 200
    d2 = page2.json()
    assert [m["text"] for m in d2["messages"]] == [
        "Ball 3 commentary",
        "Ball 4 commentary",
    ]
    assert d2["has_more"] is True

    page3 = client.get(f"/api/matches/demo/chat?limit=2&cursor={d2['next_cursor']}")
    assert page3.status_code == 200
    d3 = page3.json()
    assert [m["text"] for m in d3["messages"]] == ["Ball 5 commentary"]
    assert d3["has_more"] is False
    assert d3["next_cursor"] is None


def test_delete_own_chat_message_and_forbid_others(
    client: TestClient, db_session: Session
) -> None:
    """Message owner can delete their sent message; other fans receive 403 Forbidden."""
    ensure_demo_match(db_session)
    _override_moderation(client, _StubModerationProvider())
    _, owner_token = _create_user_and_token(
        client, db_session, name="Owner Fan", email="chat_del_owner@example.com"
    )
    _, other_token = _create_user_and_token(
        client, db_session, name="Other Fan", email="chat_del_other@example.com"
    )

    created = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"text": "Delete me later"},
    )
    assert created.status_code == 201
    msg_id = created.json()["id"]

    # Another fan cannot delete someone else's message
    forbidden = client.delete(
        f"/api/matches/demo/chat/{msg_id}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert forbidden.status_code == 403

    # Owner deletes their own message and WebSocket receives chat_message_deleted
    with client.websocket_connect(f"/ws?matchId=demo&since=0&token={other_token}") as ws:
        deleted = client.delete(
            f"/api/matches/demo/chat/{msg_id}",
            headers={"Authorization": f"Bearer {owner_token}"},
        )
        assert deleted.status_code == 200
        assert deleted.json()["status"] == "deleted"
        ws_ev = ws.receive_json()
        assert ws_ev["type"] == "chat_message_deleted"
        assert ws_ev["message_id"] == msg_id

    history = client.get("/api/matches/demo/chat")
    assert history.status_code == 200
    assert history.json()["messages"] == []
