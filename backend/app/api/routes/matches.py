from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import require_admin, require_fan_or_admin
from app.db.session import _get_session_factory, get_db
from app.models.user import User
from app.realtime.manager import ws_manager
from app.schemas.match import (
    AskMatchResponse,
    BallResponse,
    BallsListResponse,
    InningsScoreResponse,
    MatchListResponse,
    MatchResponse,
    SimulateRequest,
    SimulateResponse,
)
from app.services.ai_service import AIProvider, answer_match_question, get_ai_provider
from app.services.commentary_service import schedule_ai_commentary
from app.services.match_service import (
    DEMO_MATCH_ID,
    ensure_demo_match,
    get_balls_since,
    list_matches as db_list_matches,
)
from app.services.notification_service import schedule_wicket_notification
from app.simulator.demo_simulator import demo_simulator, simulate_deliveries

router = APIRouter(tags=["Matches & Live Scoring"])


class PredictionCreateRequest(BaseModel):
    match_id: str = Field(..., min_length=1)
    over_number: int = Field(..., ge=1, le=50)
    bucket: str = Field(..., pattern="^(0-5|6-10|11\\+)$")


class ChatCreateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)


class AskMatchRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)


@router.get("/matches", response_model=MatchListResponse)
def list_matches(
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> MatchListResponse:
    """Return all available matches and their current innings scoreboards."""
    matches = db_list_matches(db)
    if not matches:
        ensure_demo_match(db)
        matches = db_list_matches(db)
    return MatchListResponse(
        matches=[MatchResponse.model_validate(m) for m in matches]
    )


@router.get("/matches/{match_id}/balls", response_model=BallsListResponse)
def get_match_balls(
    match_id: str,
    since: int = Query(default=0, ge=0),
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> BallsListResponse:
    """Return all persisted deliveries for a match with seq > since."""
    balls = get_balls_since(db, match_id=match_id, since_seq=since)
    return BallsListResponse(
        balls=[BallResponse.model_validate(b) for b in balls]
    )


@router.post("/matches/{match_id}/simulate", response_model=SimulateResponse)
async def simulate_match(
    match_id: str,
    payload: SimulateRequest = SimulateRequest(),
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SimulateResponse:
    """Admin-only endpoint to trigger match delivery simulation."""
    balls, score, extra_events = simulate_deliveries(
        db, match_id=match_id, count=payload.deliveries
    )

    for ball in balls:
        await ws_manager.publish_ball(ball)
    for ev in extra_events:
        await ws_manager.publish_event(match_id, ev)
    # Schedule non-blocking AI commentary only after DB commit and WS broadcast
    session_factory = _get_session_factory()
    for ball in balls:
        schedule_ai_commentary(ball.id, match_id, session_factory)
        if ball.wicket:
            schedule_wicket_notification(ball.id, session_factory)

    if payload.start_background and match_id == DEMO_MATCH_ID:
        await demo_simulator.start(_get_session_factory())

    return SimulateResponse(
        status="simulated",
        match_id=match_id,
        deliveries_simulated=len(balls),
        background_running=demo_simulator.is_running,
        balls=[BallResponse.model_validate(b) for b in balls],
        scoreboard=InningsScoreResponse.model_validate(score),
    )


@router.post("/predictions")
def submit_prediction(
    payload: PredictionCreateRequest,
    current_user: User = Depends(require_fan_or_admin),
) -> dict:
    """Submit an over-runs prediction (Fan or Admin)."""
    return {
        "status": "locked",
        "user_id": current_user.id,
        "match_id": payload.match_id,
        "over_number": payload.over_number,
        "bucket": payload.bucket,
    }


@router.post("/chat/{room_id}")
def post_chat_message(
    room_id: str,
    payload: ChatCreateRequest,
    current_user: User = Depends(require_fan_or_admin),
) -> dict:
    """Post a message to a matchday fan chat room (Fan or Admin)."""
    return {
        "room_id": room_id,
        "author_id": current_user.id,
        "author_name": current_user.name,
        "text": payload.text,
    }


@router.post("/matches/{match_id}/ask", response_model=AskMatchResponse)
async def ask_match_ai(
    match_id: str,
    payload: AskMatchRequest,
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
    ai_provider: AIProvider = Depends(get_ai_provider),
) -> AskMatchResponse:
    """Answer a match question strictly grounded in persisted PostgreSQL match data."""
    answer, source = await answer_match_question(
        db,
        match_id=match_id,
        question=payload.question,
        provider=ai_provider,
    )
    return AskMatchResponse(answer=answer, source=source)
