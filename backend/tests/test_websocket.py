import asyncio
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from starlette.websockets import WebSocketDisconnect

from app.core.security import create_access_token, hash_password
from app.models.user import User, UserRole
from app.realtime.manager import MatchConnectionManager, ws_manager
from app.services.match_service import ensure_demo_match


def _create_user_and_token(
    client: TestClient,
    db_session: Session,
    *,
    email: str,
    role: UserRole,
) -> tuple[User, str]:
    user = User(
        name=f"WS {role.value.title()}",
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


def test_websocket_connection_and_event_structure(
    client: TestClient, db_session: Session
) -> None:
    """Successful WS connection receives live ball events with exact Phase 3 schema."""
    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, email="ws_fan@example.com", role=UserRole.FAN
    )
    _, admin_token = _create_user_and_token(
        client, db_session, email="ws_admin@example.com", role=UserRole.ADMIN
    )

    with client.websocket_connect(f"/ws?matchId=demo&since=0&token={fan_token}") as ws:
        assert ws_manager.subscriber_count("demo") == 1

        sim_res = client.post(
            "/api/matches/demo/simulate",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"deliveries": 2},
        )
        assert sim_res.status_code == 200

        ev1 = ws.receive_json()
        ev2 = ws.receive_json()

        expected_keys = {
            "type",
            "seq",
            "match_id",
            "innings",
            "over_number",
            "ball_number",
            "runs_batter",
            "extras",
            "total_runs",
            "wicket",
        }
        assert set(ev1.keys()) == expected_keys
        assert ev1["type"] == "ball"
        assert ev1["match_id"] == "demo"
        assert ev1["seq"] == 1
        assert ev2["seq"] == 2

    # Client disconnect cleanup
    assert ws_manager.subscriber_count("demo") == 0


def test_multiple_clients_receive_same_delivery(
    client: TestClient, db_session: Session
) -> None:
    """Multiple subscribed WebSocket clients receive the same broadcast delivery."""
    ensure_demo_match(db_session)
    _, fan1_token = _create_user_and_token(
        client, db_session, email="ws_multi1@example.com", role=UserRole.FAN
    )
    _, fan2_token = _create_user_and_token(
        client, db_session, email="ws_multi2@example.com", role=UserRole.FAN
    )
    _, admin_token = _create_user_and_token(
        client, db_session, email="ws_multi_admin@example.com", role=UserRole.ADMIN
    )

    with client.websocket_connect(
        "/ws?matchId=demo&since=0",
        headers={"Authorization": f"Bearer {fan1_token}"},
    ) as ws1:
        with client.websocket_connect(
            f"/ws?matchId=demo&since=0&token={fan2_token}"
        ) as ws2:
            assert ws_manager.subscriber_count("demo") == 2

            sim_res = client.post(
                "/api/matches/demo/simulate",
                headers={"Authorization": f"Bearer {admin_token}"},
                json={"deliveries": 1},
            )
            assert sim_res.status_code == 200

            ev1 = ws1.receive_json()
            ev2 = ws2.receive_json()
            assert ev1 == ev2
            assert ev1["seq"] == 1

    assert ws_manager.subscriber_count("demo") == 0


def test_reconnection_recovers_every_missed_ball(
    client: TestClient, db_session: Session
) -> None:
    """Reconnecting with since=last_seq replays all missed deliveries in ascending order."""
    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, email="ws_reconn@example.com", role=UserRole.FAN
    )
    _, admin_token = _create_user_and_token(
        client, db_session, email="ws_reconn_admin@example.com", role=UserRole.ADMIN
    )

    # First connection receives seq 1 and 2, then disconnects
    with client.websocket_connect(f"/ws?matchId=demo&since=0&token={fan_token}") as ws:
        client.post(
            "/api/matches/demo/simulate",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"deliveries": 2},
        )
        assert ws.receive_json()["seq"] == 1
        assert ws.receive_json()["seq"] == 2

    # Deliveries 3, 4, 5 happen while client is disconnected
    client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"deliveries": 3},
    )

    # Reconnect with since=2 -> recovers 3, 4, 5, then receives live seq 6
    with client.websocket_connect(f"/ws?matchId=demo&since=2&token={fan_token}") as ws:
        recovered = [ws.receive_json()["seq"] for _ in range(3)]
        assert recovered == [3, 4, 5]

        client.post(
            "/api/matches/demo/simulate",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"deliveries": 1},
        )
        live_ev = ws.receive_json()
        assert live_ev["seq"] == 6


def test_no_duplicates_or_missed_events_during_replay_transition() -> None:
    """Manager buffers live events during DB replay, deduplicates overlap, and misses none."""

    async def _run() -> None:
        mgr = MatchConnectionManager()
        sub = await mgr.subscribe("demo", since_seq=2)

        # Simulate live events arriving while DB replay is in progress:
        # seq=3 (already in DB replay -> should be deduplicated)
        # seq=4 and seq=5 (committed mid-replay -> must NOT be missed)
        await mgr.publish_event("demo", {"type": "ball", "seq": 3, "match_id": "demo"})
        await mgr.publish_event("demo", {"type": "ball", "seq": 5, "match_id": "demo"})
        await mgr.publish_event("demo", {"type": "ball", "seq": 4, "match_id": "demo"})

        # DB replay sent up to seq=3
        buffered = await mgr.finish_replay(sub, replay_last_seq=3)
        assert [e["seq"] for e in buffered] == [4, 5]

        # Subsequent live event goes straight to queue
        await mgr.publish_event("demo", {"type": "ball", "seq": 6, "match_id": "demo"})
        live = await sub.queue.get()
        assert live["seq"] == 6

        await mgr.unsubscribe(sub)
        assert mgr.subscriber_count("demo") == 0

    asyncio.run(_run())


def test_invalid_match_id_rejected(client: TestClient, db_session: Session) -> None:
    """Connecting to a non-existent matchId is rejected."""
    _, fan_token = _create_user_and_token(
        client, db_session, email="ws_badmatch@example.com", role=UserRole.FAN
    )

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(
            f"/ws?matchId=does-not-exist&since=0&token={fan_token}"
        ):
            pass


def test_unauthorized_websocket_rejected(
    client: TestClient, db_session: Session
) -> None:
    """Missing, invalid, or expired tokens are rejected before accepting WebSocket."""
    ensure_demo_match(db_session)
    user, _ = _create_user_and_token(
        client, db_session, email="ws_unauth@example.com", role=UserRole.FAN
    )

    # Missing token
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws?matchId=demo&since=0"):
            pass

    # Malformed token
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws?matchId=demo&since=0&token=invalid.jwt.token"):
            pass

    # Expired token
    expired = create_access_token(
        user_id=user.id,
        role="fan",
        expires_delta=timedelta(minutes=-5),
    )
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws?matchId=demo&since=0&token={expired}"):
            pass
