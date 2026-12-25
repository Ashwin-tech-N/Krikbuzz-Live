import asyncio

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.match import MatchStatus
from app.models.user import User, UserRole
from app.services.match_service import (
    DeliveryInput,
    create_match,
    get_balls_since,
    record_delivery,
)
from app.services.scoring_engine import (
    calculate_run_rate,
    compute_innings_summary,
    format_overs,
    is_legal_delivery,
)
from app.simulator.demo_simulator import DemoMatchSimulator


def _create_user_and_token(
    client: TestClient,
    db_session: Session,
    *,
    email: str,
    role: UserRole,
) -> str:
    user = User(
        name=f"Test {role.value.title()}",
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
    return res.json()["token"]


def test_match_creation_and_retrieval(
    client: TestClient, db_session: Session
) -> None:
    """Match creation persists to DB and GET /api/matches returns persisted matches."""
    create_match(
        db_session,
        match_id="ind-eng-1st-t20",
        name="IND vs ENG · 1st T20I",
        team_a="IND",
        team_b="ENG",
        match_status=MatchStatus.LIVE,
    )

    token = _create_user_and_token(
        client, db_session, email="fan1@example.com", role=UserRole.FAN
    )
    res = client.get("/api/matches", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    matches = res.json()["matches"]
    assert len(matches) == 1
    assert matches[0]["id"] == "ind-eng-1st-t20"
    assert matches[0]["team_a"] == "IND"
    assert matches[0]["team_b"] == "ENG"
    assert matches[0]["status"] == "live"
    assert matches[0]["innings_scores"][0]["overs"] == "0.0"


def test_delivery_persistence_and_increasing_seq(db_session: Session) -> None:
    """Deliveries persist with strictly increasing sequence numbers per match."""
    match = create_match(
        db_session,
        match_id="seq-test",
        name="Test Match",
        team_a="IND",
        team_b="AUS",
    )

    b1, _ = record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=4, commentary="Four!"),
    )
    b2, _ = record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=1, commentary="Single."),
    )
    b3, score = record_delivery(
        db_session,
        match,
        DeliveryInput(batter="V. Kohli", bowler="M. Starc", runs_batter=6, commentary="Six!"),
    )

    assert [b1.seq, b2.seq, b3.seq] == [1, 2, 3]
    assert score.total_runs == 11
    assert score.legal_balls == 3
    assert score.overs == "0.3"


def test_legal_ball_counting_and_overs_formatting(db_session: Session) -> None:
    """Legal balls are tracked as an integer and formatted cleanly without floats."""
    assert format_overs(0) == "0.0"
    assert format_overs(5) == "0.5"
    assert format_overs(6) == "1.0"
    assert format_overs(14) == "2.2"

    match = create_match(
        db_session,
        match_id="overs-test",
        name="Overs Test",
        team_a="IND",
        team_b="AUS",
    )
    for _ in range(7):
        _, score = record_delivery(
            db_session,
            match,
            DeliveryInput(batter="V. Kohli", bowler="P. Cummins", runs_batter=1, commentary="1 run"),
        )
    assert score.legal_balls == 7
    assert score.overs == "1.1"


def test_wide_and_no_ball_calculations(db_session: Session) -> None:
    """Wides and no-balls add runs/extras but do NOT count as legal balls."""
    assert is_legal_delivery("wide") is False
    assert is_legal_delivery("no_ball") is False

    match = create_match(
        db_session,
        match_id="extras-illegal",
        name="Extras Illegal Test",
        team_a="IND",
        team_b="AUS",
    )

    # 1 wide (+1)
    _, score = record_delivery(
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
    assert score.total_runs == 1
    assert score.legal_balls == 0
    assert score.overs == "0.0"

    # 1 no-ball with 4 off the bat (+5 total)
    _, score = record_delivery(
        db_session,
        match,
        DeliveryInput(
            batter="R. Sharma",
            bowler="M. Starc",
            runs_batter=4,
            extras=1,
            extra_type="no_ball",
            commentary="No ball four!",
        ),
    )
    assert score.total_runs == 6
    assert score.legal_balls == 0
    assert score.overs == "0.0"

    # 1 legal dot ball -> now 0.1
    _, score = record_delivery(
        db_session,
        match,
        DeliveryInput(batter="R. Sharma", bowler="M. Starc", runs_batter=0, commentary="Dot"),
    )
    assert score.total_runs == 6
    assert score.legal_balls == 1
    assert score.overs == "0.1"


def test_bye_and_leg_bye_calculations(db_session: Session) -> None:
    """Byes and leg-byes add extras and DO count as legal deliveries."""
    assert is_legal_delivery("bye") is True
    assert is_legal_delivery("leg_bye") is True

    match = create_match(
        db_session,
        match_id="extras-legal",
        name="Extras Legal Test",
        team_a="IND",
        team_b="AUS",
    )

    record_delivery(
        db_session,
        match,
        DeliveryInput(
            batter="S. Gill",
            bowler="J. Hazlewood",
            runs_batter=0,
            extras=2,
            extra_type="bye",
            commentary="2 byes",
        ),
    )
    _, score = record_delivery(
        db_session,
        match,
        DeliveryInput(
            batter="S. Gill",
            bowler="J. Hazlewood",
            runs_batter=0,
            extras=1,
            extra_type="leg_bye",
            commentary="1 leg bye",
        ),
    )

    assert score.total_runs == 3
    assert score.legal_balls == 2
    assert score.overs == "0.2"


def test_wicket_counting_and_run_rate_calculation(db_session: Session) -> None:
    """Wickets increment accurately and run rate uses exact integer legal_balls."""
    assert calculate_run_rate(0, 0) == 0.0
    assert calculate_run_rate(18, 12) == 9.0
    assert calculate_run_rate(10, 4) == 15.0  # 10 runs in 0.4 overs = 15.00 RPO

    match = create_match(
        db_session,
        match_id="wicket-rr-test",
        name="Wicket & RR Test",
        team_a="IND",
        team_b="AUS",
    )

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
    _, score = record_delivery(
        db_session,
        match,
        DeliveryInput(
            batter="V. Kohli",
            bowler="M. Starc",
            runs_batter=0,
            wicket=True,
            wicket_type="caught",
            commentary="Caught!",
        ),
    )

    assert score.total_runs == 10
    assert score.wickets == 2
    assert score.legal_balls == 4
    assert score.overs == "0.4"
    assert score.run_rate == 15.0

    # Cross-check persisted scoreboard against pure scoring_engine aggregation
    balls = get_balls_since(db_session, "wicket-rr-test", since_seq=0)
    summary = compute_innings_summary(balls)
    assert summary.total_runs == score.total_runs
    assert summary.wickets == score.wickets
    assert summary.legal_balls == score.legal_balls
    assert summary.overs == score.overs
    assert summary.run_rate == score.run_rate
    assert summary.fours == 1
    assert summary.sixes == 1


def test_admin_only_simulator_authorization(
    client: TestClient, db_session: Session
) -> None:
    """Only authenticated Admin users can trigger POST /api/matches/{id}/simulate."""
    fan_token = _create_user_and_token(
        client, db_session, email="fan_sim@example.com", role=UserRole.FAN
    )
    admin_token = _create_user_and_token(
        client, db_session, email="admin_sim@example.com", role=UserRole.ADMIN
    )

    # Unauthenticated -> 401
    unauth = client.post("/api/matches/demo/simulate", json={"deliveries": 2})
    assert unauth.status_code == 401

    # Fan -> 403
    fan_res = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {fan_token}"},
        json={"deliveries": 2},
    )
    assert fan_res.status_code == 403

    # Admin -> 200 and persists deliveries
    admin_res = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"deliveries": 3},
    )
    assert admin_res.status_code == 200
    body = admin_res.json()
    assert body["status"] == "simulated"
    assert body["match_id"] == "demo"
    assert body["deliveries_simulated"] == 3
    assert [b["seq"] for b in body["balls"]] == [1, 2, 3]


def test_retrieve_balls_using_since_parameter(
    client: TestClient, db_session: Session
) -> None:
    """GET /api/matches/{id}/balls?since={seq} returns only deliveries with seq > since."""
    admin_token = _create_user_and_token(
        client, db_session, email="admin_balls@example.com", role=UserRole.ADMIN
    )
    fan_token = _create_user_and_token(
        client, db_session, email="fan_balls@example.com", role=UserRole.FAN
    )

    # Simulate 4 deliveries as Admin
    sim_res = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"deliveries": 4},
    )
    assert sim_res.status_code == 200

    # Fetch all balls (since=0)
    all_res = client.get(
        "/api/matches/demo/balls?since=0",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert all_res.status_code == 200
    assert [b["seq"] for b in all_res.json()["balls"]] == [1, 2, 3, 4]

    # Fetch incremental balls (since=2)
    inc_res = client.get(
        "/api/matches/demo/balls?since=2",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert inc_res.status_code == 200
    assert [b["seq"] for b in inc_res.json()["balls"]] == [3, 4]

    # Fetch after latest (since=4) -> empty list
    empty_res = client.get(
        "/api/matches/demo/balls?since=4",
        headers={"Authorization": f"Bearer {fan_token}"},
    )
    assert empty_res.status_code == 200
    assert empty_res.json() == {"balls": []}


def test_demo_simulator_prevents_duplicate_tasks(db_session: Session) -> None:
    """Calling DemoMatchSimulator.start() twice only creates one background task."""

    async def _run() -> None:
        sim = DemoMatchSimulator(interval_seconds=60.0)
        started_first = await sim.start(lambda: db_session)
        started_second = await sim.start(lambda: db_session)
        assert started_first is True
        assert started_second is False
        assert sim.is_running is True
        await sim.stop()
        assert sim.is_running is False

    asyncio.run(_run())
