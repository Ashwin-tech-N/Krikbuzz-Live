from dataclasses import dataclass
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.match import Ball, InningsScore, Match, MatchStatus
from app.models.prediction import Prediction
from app.models.user import User
from app.schemas.prediction import LeaderboardEntryResponse, PredictionSubmitRequest
from app.services.match_service import get_match_or_404
from app.services.scoring_engine import is_legal_delivery

BUCKET_ORDER: tuple[str, ...] = ("0-5", "6-10", "11+")
_BUCKET_INDEX: dict[str, int] = {b: idx for idx, b in enumerate(BUCKET_ORDER)}


@dataclass(frozen=True, slots=True)
class OverEvaluationResult:
    """Summary emitted when a completed over's predictions are evaluated."""

    match_id: str
    innings: int
    over_number: int
    actual_runs: int
    actual_bucket: str
    evaluated_count: int


def bucket_for_runs(runs: int) -> str:
    """Map an over's total runs (including extras) to its bucket."""
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def calculate_prediction_points(predicted_bucket: str, actual_runs: int) -> int:
    """Award 10 points for exact bucket, 3 for adjacent, 0 otherwise."""
    if predicted_bucket not in _BUCKET_INDEX:
        raise ValueError(f"Invalid prediction bucket: {predicted_bucket!r}")
    actual_bucket = bucket_for_runs(actual_runs)
    distance = abs(_BUCKET_INDEX[predicted_bucket] - _BUCKET_INDEX[actual_bucket])
    if distance == 0:
        return 10
    if distance == 1:
        return 3
    return 0


def is_over_started(
    db: Session, match: Match, innings: int, over_number: int
) -> bool:
    """Return True if the specified over has already begun (or innings is finished)."""
    if innings < match.current_innings:
        return True
    if innings > match.current_innings:
        return False

    score = db.scalar(
        select(InningsScore).where(
            InningsScore.match_id == match.id,
            InningsScore.innings == innings,
        )
    )
    if score is not None and score.legal_balls > over_number * 6:
        return True

    first_ball_of_over = db.scalar(
        select(Ball.id)
        .where(
            Ball.match_id == match.id,
            Ball.innings == innings,
            Ball.over_number >= over_number,
        )
        .limit(1)
    )
    return first_ball_of_over is not None


def submit_prediction(
    db: Session,
    *,
    user_id: int,
    match_id: str,
    payload: PredictionSubmitRequest,
) -> Prediction:
    """Validate and persist a Fan's over prediction with backend lock enforcement."""
    match = get_match_or_404(db, match_id)

    if match.status == MatchStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Predictions are closed because this match has already completed.",
        )

    if payload.innings < match.current_innings:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Innings {payload.innings} has already finished.",
        )

    if is_over_started(db, match, payload.innings, payload.over):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Predictions are locked because over {payload.over} has already begun.",
        )

    prediction = Prediction(
        user_id=user_id,
        match_id=match_id,
        innings=payload.innings,
        over_number=payload.over,
        bucket=payload.bucket,
    )
    db.add(prediction)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted a prediction for this over.",
        )
    db.refresh(prediction)
    return prediction


def evaluate_completed_over(
    db: Session,
    *,
    match_id: str,
    innings: int,
    over_number: int,
) -> OverEvaluationResult | None:
    """Evaluate all unevaluated predictions for an over if all 6 legal balls are bowled.

    Returns None for partial/incomplete overs. Guarantees each prediction is evaluated
    only once via the `evaluated_at IS NULL` filter.
    """
    over_balls = list(
        db.scalars(
            select(Ball).where(
                Ball.match_id == match_id,
                Ball.innings == innings,
                Ball.over_number == over_number,
            )
        ).all()
    )
    legal_count = sum(1 for b in over_balls if is_legal_delivery(b.extra_type))
    if legal_count < 6:
        return None

    actual_runs = sum(b.total_runs for b in over_balls)
    actual_bucket = bucket_for_runs(actual_runs)

    pending_predictions = list(
        db.scalars(
            select(Prediction).where(
                Prediction.match_id == match_id,
                Prediction.innings == innings,
                Prediction.over_number == over_number,
                Prediction.evaluated_at.is_(None),
            )
        ).all()
    )

    if not pending_predictions:
        return None

    evaluated_time = datetime.now(timezone.utc)
    for pred in pending_predictions:
        pred.points = calculate_prediction_points(pred.bucket, actual_runs)
        pred.evaluated_at = evaluated_time

    db.commit()
    return OverEvaluationResult(
        match_id=match_id,
        innings=innings,
        over_number=over_number,
        actual_runs=actual_runs,
        actual_bucket=actual_bucket,
        evaluated_count=len(pending_predictions),
    )


def get_user_match_predictions(
    db: Session, *, user_id: int, match_id: str
) -> list[Prediction]:
    """Return all predictions submitted by a user for a match, newest first."""
    get_match_or_404(db, match_id)
    stmt = (
        select(Prediction)
        .where(Prediction.user_id == user_id, Prediction.match_id == match_id)
        .order_by(Prediction.innings.desc(), Prediction.over_number.desc())
    )
    return list(db.scalars(stmt).all())


def get_match_leaderboard(
    db: Session, match_id: str
) -> list[LeaderboardEntryResponse]:
    """Return ranked leaderboard entries for a match without exposing sensitive user fields."""
    get_match_or_404(db, match_id)

    total_points_expr = func.coalesce(func.sum(Prediction.points), 0)
    total_preds_expr = func.count(Prediction.id)
    correct_preds_expr = func.coalesce(
        func.sum(case((Prediction.points == 10, 1), else_=0)), 0
    )
    earliest_achievement_expr = func.coalesce(
        func.max(Prediction.evaluated_at), func.max(Prediction.created_at)
    )

    stmt = (
        select(
            User.id,
            User.name,
            total_points_expr.label("total_points"),
            total_preds_expr.label("total_predictions"),
            correct_preds_expr.label("correct_predictions"),
            earliest_achievement_expr.label("achieved_at"),
        )
        .join(Prediction, Prediction.user_id == User.id)
        .where(Prediction.match_id == match_id)
        .group_by(User.id, User.name)
        .order_by(
            total_points_expr.desc(),
            correct_preds_expr.desc(),
            earliest_achievement_expr.asc(),
            User.id.asc(),
        )
    )

    rows = db.execute(stmt).all()
    return [
        LeaderboardEntryResponse(
            rank=index,
            user_name=row.name,
            total_points=int(row.total_points),
            total_predictions=int(row.total_predictions),
            correct_predictions=int(row.correct_predictions),
        )
        for index, row in enumerate(rows, start=1)
    ]
