from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.match import MatchStatus
from app.models.prediction import Prediction
from app.models.user import User, UserRole
from app.services.match_service import DeliveryInput, create_match, ensure_demo_match, record_delivery
from app.services.prediction_service import (
    bucket_for_runs,
    calculate_prediction_points,
    evaluate_completed_over,
)


def _create_user_and_token(
    client: TestClient,
    db_session: Session,
    *,
    name: str,
    email: str,
    role: UserRole,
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


def test_successful_prediction_submission(
    client: TestClient, db_session: Session
) -> None:
    """Authenticated Fan can submit a valid prediction for an upcoming over."""
    ensure_demo_match(db_session)
    user, fan_token = _create_user_and_token(
        client, db_session, name="Rohan", email="pred_fan@example.com", role=UserRole.FAN
    )

    res = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 0, "bucket": "6-10"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["user_id"] == user.id
    assert data["match_id"] == "demo"
    assert data["innings"] == 1
    assert data["over_number"] == 0
    assert data["bucket"] == "6-10"
    assert data["points"] is None
    assert data["evaluated_at"] is None

    mine = client.get(
        "/api/matches/demo/predictions/me",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert mine.status_code == 200
    assert len(mine.json()) == 1
    assert mine.json()[0]["over_number"] == 0


def test_invalid_bucket_rejected(client: TestClient, db_session: Session) -> None:
    """Invalid prediction bucket values are rejected with 422."""
    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, name="Rohan", email="pred_badbucket@example.com", role=UserRole.FAN
    )

    res = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 0, "bucket": "1-5"},
    )
    assert res.status_code == 422


def test_duplicate_prediction_rejected(client: TestClient, db_session: Session) -> None:
    """Submitting a second prediction for the same match, innings, and over returns 409."""
    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, name="Rohan", email="pred_dup@example.com", role=UserRole.FAN
    )

    first = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 1, "bucket": "0-5"},
    )
    assert first.status_code == 201

    second = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 1, "bucket": "6-10"},
    )
    assert second.status_code == 409


def test_unauthenticated_and_role_authorization(
    client: TestClient, db_session: Session
) -> None:
    """Unauthenticated -> 401; Admin -> 403; Fan -> 201."""
    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, name="Fan", email="pred_role_fan@example.com", role=UserRole.FAN
    )
    _, admin_token = _create_user_and_token(
        client, db_session, name="Admin", email="pred_role_admin@example.com", role=UserRole.ADMIN
    )

    unauth = client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 2, "bucket": "6-10"},
    )
    assert unauth.status_code == 401

    admin_res = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"innings": 1, "over": 2, "bucket": "6-10"},
    )
    assert admin_res.status_code == 403

    fan_res = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 2, "bucket": "6-10"},
    )
    assert fan_res.status_code == 201


def test_prediction_locking_at_over_start_and_completed_match(
    client: TestClient, db_session: Session
) -> None:
    """Predictions lock as soon as the over begins (even on a wide) and on completed matches."""
    match = ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, name="Lock Fan", email="pred_lock@example.com", role=UserRole.FAN
    )

    # First delivery of over 0 is a wide -> over 0 has begun!
    record_delivery(
        db_session,
        match,
        DeliveryInput(
            batter="R. Sharma",
            bowler="M. Starc",
            runs_batter=0,
            extras=1,
            extra_type="wide",
            commentary="Wide",
        ),
    )

    locked_res = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 0, "bucket": "6-10"},
    )
    assert locked_res.status_code == 409

    # Over 1 is still open
    open_res = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 1, "bucket": "6-10"},
    )
    assert open_res.status_code == 201

    # Completed match rejects all predictions
    create_match(
        db_session,
        match_id="done-match",
        name="Done Match",
        team_a="IND",
        team_b="AUS",
        match_status=MatchStatus.COMPLETED,
    )
    completed_res = client.post(
        "/api/matches/done-match/predictions",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"innings": 1, "over": 0, "bucket": "0-5"},
    )
    assert completed_res.status_code == 400


def test_prediction_scoring_exact_adjacent_and_incorrect() -> None:
    """Exact=10, Adjacent=3, Non-adjacent (0-5 vs 11+)=0."""
    assert bucket_for_runs(0) == "0-5"
    assert bucket_for_runs(5) == "0-5"
    assert bucket_for_runs(6) == "6-10"
    assert bucket_for_runs(10) == "6-10"
    assert bucket_for_runs(11) == "11+"
    assert bucket_for_runs(24) == "11+"

    # Exact
    assert calculate_prediction_points("0-5", 4) == 10
    assert calculate_prediction_points("6-10", 8) == 10
    assert calculate_prediction_points("11+", 15) == 10

    # Adjacent
    assert calculate_prediction_points("0-5", 7) == 3
    assert calculate_prediction_points("6-10", 3) == 3
    assert calculate_prediction_points("6-10", 14) == 3
    assert calculate_prediction_points("11+", 9) == 3

    # Non-adjacent (0-5 and 11+ are NOT adjacent)
    assert calculate_prediction_points("0-5", 12) == 0
    assert calculate_prediction_points("11+", 2) == 0


def test_extras_calculation_and_no_double_evaluation(
    client: TestClient, db_session: Session
) -> None:
    """Extras count toward over total; wides/no-balls do not finish an over; no double eval."""
    match = ensure_demo_match(db_session)
    u1, t1 = _create_user_and_token(
        client, db_session, name="User One", email="eval1@example.com", role=UserRole.FAN
    )
    u2, t2 = _create_user_and_token(
        client, db_session, name="User Two", email="eval2@example.com", role=UserRole.FAN
    )
    u3, t3 = _create_user_and_token(
        client, db_session, name="User Three", email="eval3@example.com", role=UserRole.FAN
    )

    # Submit predictions for over 0 before it starts
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t1}"},
        json={"innings": 1, "over": 0, "bucket": "11+"},
    )
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t2}"},
        json={"innings": 1, "over": 0, "bucket": "6-10"},
    )
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t3}"},
        json={"innings": 1, "over": 0, "bucket": "0-5"},
    )

    # Bowl 1 wide (+1) + 1 no-ball with 4 (+5) + 5 legal balls of 1 run each (+5) = 11 runs, 5 legal balls
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="A", bowler="B", runs_batter=0, extras=1, extra_type="wide", commentary="wd"),
    )
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="A", bowler="B", runs_batter=4, extras=1, extra_type="no_ball", commentary="nb4"),
    )
    for _ in range(5):
        record_delivery(
            db_session,
            match,
            DeliveryInput(batter="A", bowler="B", runs_batter=1, commentary="1"),
        )

    # Over is still incomplete (5 legal balls) -> must NOT evaluate
    assert evaluate_completed_over(db_session, match_id="demo", innings=1, over_number=0) is None

    # 6th legal ball: 1 leg-bye (+1) -> total 12 runs (bucket 11+)
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="A", bowler="B", runs_batter=0, extras=1, extra_type="leg_bye", commentary="lb"),
    )

    result = evaluate_completed_over(db_session, match_id="demo", innings=1, over_number=0)
    assert result is not None
    assert result.actual_runs == 12
    assert result.actual_bucket == "11+"
    assert result.evaluated_count == 3

    # Verify points: u1 (11+) -> 10, u2 (6-10) -> 3, u3 (0-5) -> 0
    p1 = db_session.query(Prediction).filter_by(user_id=u1.id).one()
    p2 = db_session.query(Prediction).filter_by(user_id=u2.id).one()
    p3 = db_session.query(Prediction).filter_by(user_id=u3.id).one()
    assert p1.points == 10
    assert p2.points == 3
    assert p3.points == 0
    first_eval_time = p1.evaluated_at

    # Second evaluation call must be a no-op (no double evaluation)
    second_result = evaluate_completed_over(db_session, match_id="demo", innings=1, over_number=0)
    assert second_result is None
    db_session.refresh(p1)
    assert p1.evaluated_at == first_eval_time


def test_leaderboard_ranking_and_tie_breaking(
    client: TestClient, db_session: Session
) -> None:
    """Leaderboard sorts by total_points DESC, correct_predictions DESC, earliest achievement ASC."""
    match = ensure_demo_match(db_session)
    _, t_alice = _create_user_and_token(
        client, db_session, name="Alice", email="alice_lb@example.com", role=UserRole.FAN
    )
    _, t_bob = _create_user_and_token(
        client, db_session, name="Bob", email="bob_lb@example.com", role=UserRole.FAN
    )
    _, t_carol = _create_user_and_token(
        client, db_session, name="Carol", email="carol_lb@example.com", role=UserRole.FAN
    )

    # Over 0: Alice & Bob both predict 0-5; Carol predicts 6-10
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t_alice}"},
        json={"innings": 1, "over": 0, "bucket": "0-5"},
    )
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t_bob}"},
        json={"innings": 1, "over": 0, "bucket": "0-5"},
    )
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t_carol}"},
        json={"innings": 1, "over": 0, "bucket": "6-10"},
    )

    # Over 1: Bob predicts 6-10; Alice & Carol do not predict
    client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {t_bob}"},
        json={"innings": 1, "over": 1, "bucket": "6-10"},
    )

    # Bowl Over 0 (6 runs -> 6-10): Carol gets 10, Alice & Bob get 3
    for _ in range(6):
        record_delivery(
            db_session,
            match,
            DeliveryInput(batter="A", bowler="B", runs_batter=1, commentary="1"),
        )
    evaluate_completed_over(db_session, match_id="demo", innings=1, over_number=0)

    # Bowl Over 1 (8 runs -> 6-10): Bob gets +10 (total 13, 1 exact)
    for _ in range(4):
        record_delivery(
            db_session,
            match,
            DeliveryInput(batter="A", bowler="B", runs_batter=2, commentary="2"),
        )
    for _ in range(2):
        record_delivery(
            db_session,
            match,
            DeliveryInput(batter="A", bowler="B", runs_batter=0, commentary="0"),
        )
    evaluate_completed_over(db_session, match_id="demo", innings=1, over_number=1)

    res = client.get("/api/matches/demo/leaderboard")
    assert res.status_code == 200
    lb = res.json()["leaderboard"]
    assert len(lb) == 3

    # Bob: 13 pts (rank 1), Carol: 10 pts (rank 2), Alice: 3 pts (rank 3)
    assert [row["user_name"] for row in lb] == ["Bob", "Carol", "Alice"]
    assert [row["rank"] for row in lb] == [1, 2, 3]
    assert [row["total_points"] for row in lb] == [13, 10, 3]
    assert [row["correct_predictions"] for row in lb] == [1, 1, 0]
    assert [row["total_predictions"] for row in lb] == [2, 1, 1]

    # Ensure no sensitive user data is exposed
    for row in lb:
        assert "email" not in row
        assert "password_hash" not in row


def test_concurrent_duplicate_submissions(
    client: TestClient, db_session: Session
) -> None:
    """Concurrent submissions for the same user/over allow only one 201 and reject the rest."""
    from sqlalchemy.orm import sessionmaker
    from app.db.session import get_db

    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, name="Race Fan", email="race_fan@example.com", role=UserRole.FAN
    )

    SessionPerRequest = sessionmaker(
        autocommit=False, autoflush=False, bind=db_session.get_bind()
    )

    def _override_per_request_db():
        s = SessionPerRequest()
        try:
            yield s
        finally:
            s.close()

    client.app.dependency_overrides[get_db] = _override_per_request_db

    def _submit() -> int:
        r = client.post(
            "/api/matches/demo/predictions",
            headers={"Authorization": f"Bearer {fan_token}"},
            json={"innings": 1, "over": 4, "bucket": "6-10"},
        )
        return r.status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        statuses = list(pool.map(lambda _: _submit(), range(4)))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 3


def test_websocket_receives_prediction_and_leaderboard_events(
    client: TestClient, db_session: Session
) -> None:
    """WebSocket receives prediction_submitted, prediction_locked, prediction_evaluated, and leaderboard_updated."""
    ensure_demo_match(db_session)
    _, fan_token = _create_user_and_token(
        client, db_session, name="WS Pred Fan", email="ws_pred_fan@example.com", role=UserRole.FAN
    )
    _, admin_token = _create_user_and_token(
        client, db_session, name="WS Pred Admin", email="ws_pred_admin@example.com", role=UserRole.ADMIN
    )

    with client.websocket_connect(f"/ws?matchId=demo&since=0&token={fan_token}") as ws:
        # 1. Submit prediction -> prediction_submitted
        sub_res = client.post(
            "/api/matches/demo/predictions",
            headers={"Authorization": f"Bearer {fan_token}"},
            json={"innings": 1, "over": 0, "bucket": "6-10"},
        )
        assert sub_res.status_code == 201
        ev_sub = ws.receive_json()
        assert ev_sub["type"] == "prediction_submitted"
        assert ev_sub["over_number"] == 0
        assert "bucket" not in ev_sub  # private bucket not broadcast to other fans

        # 2. Simulate 1 delivery -> prediction_locked + ball
        sim1 = client.post(
            "/api/matches/demo/simulate",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"deliveries": 1},
        )
        assert sim1.status_code == 200
        ev1 = ws.receive_json()
        ev2 = ws.receive_json()
        assert {ev1["type"], ev2["type"]} == {"ball", "prediction_locked"}

        # 3. Simulate enough deliveries to complete over 0 -> prediction_evaluated + leaderboard_updated
        sim_rest = client.post(
            "/api/matches/demo/simulate",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"deliveries": 12},
        )
        assert sim_rest.status_code == 200

        seen_types: set[str] = set()
        for _ in range(20):
            try:
                msg = ws.receive_json()
                seen_types.add(msg["type"])
                if {"prediction_evaluated", "leaderboard_updated"}.issubset(seen_types):
                    break
            except Exception:
                break

        assert "prediction_evaluated" in seen_types
        assert "leaderboard_updated" in seen_types
