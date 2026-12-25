from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import require_fan, require_fan_or_admin
from app.db.session import get_db
from app.models.user import User
from app.realtime.manager import ws_manager
from app.schemas.prediction import (
    LeaderboardResponse,
    PredictionResponse,
    PredictionSubmitRequest,
)
from app.services.prediction_service import (
    get_match_leaderboard,
    get_user_match_predictions,
    submit_prediction,
)

router = APIRouter(tags=["Predictions & Leaderboard"])


@router.post(
    "/matches/{match_id}/predictions",
    response_model=PredictionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_match_prediction(
    match_id: str,
    payload: PredictionSubmitRequest,
    current_user: User = Depends(require_fan),
    db: Session = Depends(get_db),
) -> PredictionResponse:
    """Submit a Fan's run-bucket prediction for an upcoming over."""
    prediction = submit_prediction(
        db,
        user_id=current_user.id,
        match_id=match_id,
        payload=payload,
    )

    # Broadcast non-sensitive submission notification (no user email or private bucket)
    await ws_manager.publish_event(
        match_id,
        {
            "type": "prediction_submitted",
            "match_id": match_id,
            "innings": prediction.innings,
            "over_number": prediction.over_number,
        },
    )

    return PredictionResponse.model_validate(prediction)


@router.get(
    "/matches/{match_id}/predictions/me",
    response_model=list[PredictionResponse],
    status_code=status.HTTP_200_OK,
)
def read_my_match_predictions(
    match_id: str,
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> list[PredictionResponse]:
    """Return the authenticated user's persisted predictions for a match."""
    rows = get_user_match_predictions(db, user_id=current_user.id, match_id=match_id)
    return [PredictionResponse.model_validate(r) for r in rows]


@router.get(
    "/matches/{match_id}/leaderboard",
    response_model=LeaderboardResponse,
    status_code=status.HTTP_200_OK,
)
def read_match_leaderboard(
    match_id: str,
    db: Session = Depends(get_db),
) -> LeaderboardResponse:
    """Return ranked leaderboard entries for a match."""
    entries = get_match_leaderboard(db, match_id=match_id)
    return LeaderboardResponse(match_id=match_id, leaderboard=entries)
