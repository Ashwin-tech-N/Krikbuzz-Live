import asyncio

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import hash_password
from app.db.base import Base
from app.models.match import Ball
from app.models.user import User, UserRole
from app.services.commentary_service import (
    generate_local_ball_commentary,
    persist_ai_commentary_for_ball,
)
from app.services.match_service import DeliveryInput, ensure_demo_match, record_delivery


def _create_fan_token(client: TestClient, db_session: Session, email: str) -> str:
    user = User(
        name="Intelligence Fan",
        email=email,
        password_hash=hash_password("StrongPassword123!"),
        role=UserRole.FAN,
    )
    db_session.add(user)
    db_session.commit()
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert res.status_code == 200
    return res.json()["token"]


def test_current_score_wickets_and_overs_questions(
    client: TestClient, db_session: Session
) -> None:
    """Local engine answers current score, wickets, overs, and run rate from DB."""
    match = ensure_demo_match(db_session)
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=4, commentary="Four!"),
    )
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=6, commentary="Six!"),
    )
    record_delivery(
        db_session,
        match,
        DeliveryInput(
            batter="R. Sharma",
            bowler="M. Starc",
            runs_batter=0,
            wicket=True,
            wicket_type="bowled",
            commentary="Bowled!",
        ),
    )

    token = _create_fan_token(client, db_session, "local_score@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    score_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "What is the current score?"},
    )
    assert score_res.status_code == 200
    assert score_res.json()["source"] == "live_match_data"
    assert "10/1" in score_res.json()["answer"]
    assert "0.3 overs" in score_res.json()["answer"]

    wkts_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "How many wickets have fallen?"},
    )
    assert wkts_res.status_code == 200
    assert "1 wicket(s)" in wkts_res.json()["answer"]
    assert "R. Sharma" in wkts_res.json()["answer"]


def test_runs_required_and_balls_remaining_in_chase(
    client: TestClient, db_session: Session
) -> None:
    """2nd innings chase computes exact target, runs required, and balls remaining."""
    match = ensure_demo_match(db_session)
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=6, commentary="Six"),
    )
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=4, commentary="Four"),
    )

    match.current_innings = 2
    db_session.commit()
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="T. Head", bowler="J. Bumrah", runs_batter=4, commentary="Four"),
    )
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="T. Head", bowler="J. Bumrah", runs_batter=0, commentary="Dot"),
    )

    token = _create_fan_token(client, db_session, "local_chase@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    req_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "How many runs are required to win?"},
    )
    assert req_res.status_code == 200
    assert "7 runs from 118 balls" in req_res.json()["answer"]
    assert "target of 11" in req_res.json()["answer"]

    balls_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "How many balls are remaining?"},
    )
    assert balls_res.status_code == 200
    assert "118 legal balls" in balls_res.json()["answer"]


def test_batter_statistics_and_last_over_summary(
    client: TestClient, db_session: Session
) -> None:
    """Local engine computes individual batter statistics and last-over summary."""
    match = ensure_demo_match(db_session)
    for _ in range(5):
        record_delivery(
            db_session,
            match,
            DeliveryInput(batter="V. Kohli", bowler="P. Cummins", runs_batter=2, commentary="2"),
        )
    record_delivery(
        db_session,
        match,
        DeliveryInput(batter="V. Kohli", bowler="P. Cummins", runs_batter=4, commentary="4"),
    )

    token = _create_fan_token(client, db_session, "local_stats@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    player_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "How many runs did Kohli score?"},
    )
    assert player_res.status_code == 200
    assert "V. Kohli has scored 14 runs off 6 balls" in player_res.json()["answer"]

    over_res = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "What happened in the last over?"},
    )
    assert over_res.status_code == 200
    assert "over 1" in over_res.json()["answer"].lower()
    assert "14 run(s)" in over_res.json()["answer"]


def test_greetings_unsupported_empty_and_invalid_match(
    client: TestClient, db_session: Session
) -> None:
    """Handles greetings, unsupported queries, empty input (422), and invalid match IDs (404)."""
    ensure_demo_match(db_session)
    token = _create_fan_token(client, db_session, "local_edge@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    greet = client.post("/api/matches/demo/ask", headers=headers, json={"question": "Hello!"})
    assert greet.status_code == 200
    assert "cricket questions" in greet.json()["answer"].lower()

    unsupported = client.post(
        "/api/matches/demo/ask",
        headers=headers,
        json={"question": "What will the weather be like next Tuesday?"},
    )
    assert unsupported.status_code == 200
    assert "cannot be determined" in unsupported.json()["answer"].lower()

    empty = client.post("/api/matches/demo/ask", headers=headers, json={"question": "   "})
    assert empty.status_code == 422

    bad_match = client.post(
        "/api/matches/invalid-id/ask",
        headers=headers,
        json={"question": "What is the score?"},
    )
    assert bad_match.status_code == 404


def test_local_commentary_for_boundaries_wickets_wides_noballs_and_resilience() -> None:
    """Local commentary handles boundaries, wickets, wides, no-balls, and fails safely."""
    four_ball = Ball(
        id=1, match_id="demo", innings=1, seq=1, over_number=0, ball_number=1,
        batter="R. Sharma", bowler="M. Starc", runs_batter=4, extras=0, total_runs=4,
        wicket=False, commentary="4",
    )
    six_ball = Ball(
        id=2, match_id="demo", innings=1, seq=2, over_number=0, ball_number=2,
        batter="R. Sharma", bowler="M. Starc", runs_batter=6, extras=0, total_runs=6,
        wicket=False, commentary="6",
    )
    wicket_ball = Ball(
        id=3, match_id="demo", innings=1, seq=3, over_number=0, ball_number=3,
        batter="R. Sharma", bowler="M. Starc", runs_batter=0, extras=0, total_runs=0,
        wicket=True, wicket_type="bowled", commentary="W",
    )
    wide_ball = Ball(
        id=4, match_id="demo", innings=1, seq=4, over_number=0, ball_number=4,
        batter="V. Kohli", bowler="M. Starc", runs_batter=0, extras=1, total_runs=1,
        wicket=False, extra_type="wide", commentary="wd",
    )
    nb_ball = Ball(
        id=5, match_id="demo", innings=1, seq=5, over_number=0, ball_number=4,
        batter="V. Kohli", bowler="M. Starc", runs_batter=1, extras=1, total_runs=2,
        wicket=False, extra_type="no_ball", commentary="nb",
    )

    assert "FOUR" in generate_local_ball_commentary(four_ball).upper()
    assert "SIX" in generate_local_ball_commentary(six_ball).upper()
    assert any(w in generate_local_ball_commentary(wicket_ball).upper() for w in ("OUT", "WICKET", "GONE"))
    assert "wide" in generate_local_ball_commentary(wide_ball).lower()
    assert "no-ball" in generate_local_ball_commentary(nb_ball).lower()

    # Verify async persistence & failure resilience without any API keys
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    try:
        db = SessionLocal()
        match = ensure_demo_match(db)
        b1, _ = record_delivery(
            db, match, DeliveryInput(batter="S. Gill", bowler="P. Cummins", runs_batter=4, commentary="4")
        )
        b2, score = record_delivery(
            db, match, DeliveryInput(batter="S. Gill", bowler="P. Cummins", runs_batter=6, commentary="6")
        )
        b1_id, b2_id = b1.id, b2.id
        db.close()

        def _broken_generator(_ball: Ball) -> str:
            raise RuntimeError("Simulated generator failure")

        asyncio.run(
            persist_ai_commentary_for_ball(
                b1_id, "IND vs AUS", SessionLocal, generator=_broken_generator
            )
        )
        asyncio.run(persist_ai_commentary_for_ball(b2_id, "IND vs AUS", SessionLocal))

        check_db = SessionLocal()
        assert check_db.get(Ball, b1_id).ai_commentary is None  # type: ignore[union-attr]
        assert check_db.get(Ball, b2_id).ai_commentary is not None  # type: ignore[union-attr]
        assert score.total_runs == 10
        check_db.close()
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
