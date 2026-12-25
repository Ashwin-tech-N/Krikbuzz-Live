from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PredictionBucket = Literal["0-5", "6-10", "11+"]


class PredictionSubmitRequest(BaseModel):
    """Request body for POST /api/matches/{id}/predictions."""

    innings: int = Field(..., ge=1, le=2)
    over: int = Field(..., ge=0, le=49)
    bucket: PredictionBucket


class PredictionResponse(BaseModel):
    """Persisted fan prediction representation."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    match_id: str
    innings: int
    over_number: int
    bucket: str
    points: int | None = None
    created_at: datetime
    evaluated_at: datetime | None = None


class LeaderboardEntryResponse(BaseModel):
    """Publicly safe leaderboard row (no email or sensitive user fields)."""

    rank: int
    user_name: str
    total_points: int
    total_predictions: int
    correct_predictions: int


class LeaderboardResponse(BaseModel):
    """Response body for GET /api/matches/{id}/leaderboard."""

    match_id: str
    leaderboard: list[LeaderboardEntryResponse]
