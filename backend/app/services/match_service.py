from dataclasses import dataclass

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.match import Ball, InningsScore, Match, MatchStatus
from app.services.scoring_engine import (
    calculate_run_rate,
    compute_delivery_totals,
    compute_over_and_ball,
    format_overs,
)

DEMO_MATCH_ID = "demo"


@dataclass(frozen=True, slots=True)
class DeliveryInput:
    """Structured input for persisting a single cricket delivery."""

    batter: str
    bowler: str
    runs_batter: int = 0
    extras: int = 0
    wicket: bool = False
    wicket_type: str | None = None
    extra_type: str | None = None
    commentary: str = ""


def ensure_demo_match(db: Session) -> Match:
    """Ensure the 'demo' match exists in the database (and stays in innings 1..2)."""
    match = db.get(Match, DEMO_MATCH_ID)
    if match is None:
        match = Match(
            id=DEMO_MATCH_ID,
            name="IND vs AUS · Live Demo T20",
            team_a="IND",
            team_b="AUS",
            status=MatchStatus.LIVE,
            current_innings=1,
        )
        db.add(match)
        db.flush()
        db.add(
            InningsScore(
                match_id=match.id,
                innings=1,
                total_runs=0,
                wickets=0,
                legal_balls=0,
                overs="0.0",
                run_rate=0.0,
            )
        )
        db.commit()
        db.refresh(match)
    elif match.current_innings > 2:
        db.query(Ball).filter(Ball.match_id == match.id).delete()
        db.query(InningsScore).filter(InningsScore.match_id == match.id).delete()
        match.current_innings = 1
        db.add(
            InningsScore(
                match_id=match.id,
                innings=1,
                total_runs=0,
                wickets=0,
                legal_balls=0,
                overs="0.0",
                run_rate=0.0,
            )
        )
        db.commit()
        db.refresh(match)
    return match


def create_match(
    db: Session,
    *,
    match_id: str,
    name: str,
    team_a: str,
    team_b: str,
    match_status: MatchStatus = MatchStatus.LIVE,
) -> Match:
    """Create and persist a new match along with its initial innings scoreboard."""
    existing = db.get(Match, match_id)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Match '{match_id}' already exists.",
        )

    match = Match(
        id=match_id,
        name=name,
        team_a=team_a,
        team_b=team_b,
        status=match_status,
        current_innings=1,
    )
    db.add(match)
    db.flush()
    db.add(
        InningsScore(
            match_id=match.id,
            innings=1,
            total_runs=0,
            wickets=0,
            legal_balls=0,
            overs="0.0",
            run_rate=0.0,
        )
    )
    db.commit()
    db.refresh(match)
    return match


def list_matches(db: Session) -> list[Match]:
    """Return all persisted matches with their innings scoreboard summaries."""
    stmt = (
        select(Match)
        .options(selectinload(Match.innings_scores))
        .order_by(Match.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def get_match_or_404(db: Session, match_id: str) -> Match:
    """Fetch a match by ID or raise 404 Not Found."""
    match = db.get(Match, match_id)
    if match is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match '{match_id}' was not found.",
        )
    return match


def get_balls_since(db: Session, match_id: str, since_seq: int = 0) -> list[Ball]:
    """Return persisted deliveries for a match with seq > since_seq, ordered by seq."""
    get_match_or_404(db, match_id)
    stmt = (
        select(Ball)
        .where(Ball.match_id == match_id, Ball.seq > since_seq)
        .order_by(Ball.seq.asc())
    )
    return list(db.scalars(stmt).all())


def get_or_create_innings_score(
    db: Session, match_id: str, innings: int
) -> InningsScore:
    """Fetch or initialize the InningsScore row for a match innings."""
    stmt = select(InningsScore).where(
        InningsScore.match_id == match_id,
        InningsScore.innings == innings,
    )
    score = db.scalar(stmt)
    if score is None:
        score = InningsScore(
            match_id=match_id,
            innings=innings,
            total_runs=0,
            wickets=0,
            legal_balls=0,
            overs="0.0",
            run_rate=0.0,
        )
        db.add(score)
        db.flush()
    return score


def record_delivery(
    db: Session,
    match: Match,
    delivery: DeliveryInput,
) -> tuple[Ball, InningsScore]:
    """Persist a single delivery and atomically update the innings scoreboard."""
    total_runs, counts_as_legal = compute_delivery_totals(
        runs_batter=delivery.runs_batter,
        extras=delivery.extras,
        extra_type=delivery.extra_type,
    )

    innings = match.current_innings
    score = get_or_create_innings_score(db, match.id, innings)

    max_seq = db.scalar(
        select(func.coalesce(func.max(Ball.seq), 0)).where(Ball.match_id == match.id)
    )
    next_seq = int(max_seq or 0) + 1

    over_number, ball_number = compute_over_and_ball(score.legal_balls)

    ball = Ball(
        match_id=match.id,
        innings=innings,
        seq=next_seq,
        over_number=over_number,
        ball_number=ball_number,
        batter=delivery.batter,
        bowler=delivery.bowler,
        runs_batter=delivery.runs_batter,
        extras=delivery.extras,
        total_runs=total_runs,
        wicket=delivery.wicket,
        wicket_type=delivery.wicket_type if delivery.wicket else None,
        extra_type=delivery.extra_type,
        commentary=delivery.commentary,
    )
    db.add(ball)

    # Update scoreboard atomically in the same transaction
    score.total_runs += total_runs
    if counts_as_legal:
        score.legal_balls += 1
    if delivery.wicket:
        score.wickets = min(10, score.wickets + 1)
    score.overs = format_overs(score.legal_balls)
    score.run_rate = calculate_run_rate(score.total_runs, score.legal_balls)

    db.commit()
    db.refresh(ball)
    db.refresh(score)
    return ball, score
