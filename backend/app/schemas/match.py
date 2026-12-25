from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.match import MatchStatus

ExtraType = Literal["wide", "no_ball", "bye", "leg_bye"]
WicketType = Literal["bowled", "caught", "lbw", "run_out", "stumped", "hit_wicket"]


class InningsScoreResponse(BaseModel):
    """Scoreboard summary for a single innings."""

    model_config = ConfigDict(from_attributes=True)

    innings: int
    total_runs: int
    wickets: int
    legal_balls: int
    overs: str
    run_rate: float


class MatchResponse(BaseModel):
    """Match metadata and current innings scoreboard summaries."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    team_a: str
    team_b: str
    status: MatchStatus
    current_innings: int
    created_at: datetime
    innings_scores: list[InningsScoreResponse] = Field(default_factory=list)


class MatchListResponse(BaseModel):
    """Response for GET /api/matches."""

    matches: list[MatchResponse]


class BallResponse(BaseModel):
    """Serialized ball-by-ball delivery record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    match_id: str
    innings: int
    seq: int
    over_number: int
    ball_number: int
    batter: str
    bowler: str
    runs_batter: int
    extras: int
    total_runs: int
    wicket: bool
    wicket_type: str | None = None
    extra_type: str | None = None
    commentary: str
    ai_commentary: str | None = None
    created_at: datetime


class BallsListResponse(BaseModel):
    """Response for GET /api/matches/{id}/balls?since={seq}."""

    balls: list[BallResponse]


class SimulateRequest(BaseModel):
    """Optional payload for POST /api/matches/{id}/simulate."""

    deliveries: int = Field(default=1, ge=1, le=20)
    start_background: bool = Field(default=False)


class SimulateResponse(BaseModel):
    """Response returned after an Admin triggers match simulation."""

    status: str
    match_id: str
    deliveries_simulated: int
    background_running: bool
    balls: list[BallResponse]
    scoreboard: InningsScoreResponse | None = None


class AskMatchResponse(BaseModel):
    """Response for POST /api/matches/{id}/ask."""

    answer: str
    source: str
