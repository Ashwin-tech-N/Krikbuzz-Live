import asyncio
from contextlib import suppress
import logging

import jwt
from fastapi import (
    APIRouter,
    Depends,
    Query,
    WebSocket,
    WebSocketDisconnect,
    WebSocketException,
    status,
)
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import _get_session_factory, get_db
from app.models.match import Match
from app.models.user import User, UserRole
from app.realtime.manager import ball_to_ws_event, ws_manager
from app.services.match_service import get_balls_since

logger = logging.getLogger(__name__)

router = APIRouter(tags=["WebSockets"])


def _extract_ws_token(websocket: WebSocket, query_token: str | None) -> str | None:
    """Extract Bearer JWT from Authorization header or fallback query parameter."""
    auth_header = websocket.headers.get("authorization")
    if auth_header:
        parts = auth_header.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    if query_token and query_token.strip():
        return query_token.strip()
    return None


def _authenticate_ws_user(db: Session, token: str | None) -> User:
    """Validate JWT signature/expiration and return the authenticated DB User."""
    if not token:
        raise WebSocketException(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Authentication token required.",
        )

    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise WebSocketException(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Access token has expired.",
        )
    except jwt.InvalidTokenError:
        raise WebSocketException(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Invalid authentication token.",
        )

    sub = payload.get("sub")
    try:
        user_id = int(sub)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        raise WebSocketException(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Invalid authentication token.",
        )

    user = db.get(User, user_id)
    if user is None or user.role not in (UserRole.FAN, UserRole.ADMIN):
        raise WebSocketException(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Unauthorized user.",
        )
    return user


@router.websocket("/ws")
async def match_websocket(
    websocket: WebSocket,
    matchId: str = Query(..., min_length=1),
    since: int = Query(default=0, ge=0),
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> None:
    """Real-time ball-by-ball WebSocket stream with missed-ball recovery.

    1. Authenticate JWT and validate matchId before accepting.
    2. Subscribe to live events FIRST (buffering mode).
    3. Replay missed balls from DB (seq > since).
    4. Atomically flush deduplicated buffered events and switch to live broadcast.
    """
    raw_token = _extract_ws_token(websocket, token)
    _authenticate_ws_user(db, raw_token)

    match = db.get(Match, matchId)
    if match is None:
        raise WebSocketException(
            code=status.WS_1008_POLICY_VIOLATION,
            reason=f"Match '{matchId}' not found.",
        )

    await websocket.accept()

    # Subscribe before querying DB so no ball committed during replay is lost
    sub = await ws_manager.subscribe(matchId, since_seq=since)
    sender_task: asyncio.Task[None] | None = None

    try:
        # Query missed balls using a short-lived DB session (or injected test session)
        missed_balls = get_balls_since(db, match_id=matchId, since_seq=since)
        replay_last_seq = since
        for ball in missed_balls:
            event = ball_to_ws_event(ball)
            await websocket.send_json(event)
            replay_last_seq = max(replay_last_seq, int(event["seq"]))

        # Atomically drain buffered events & switch subscription to live queue
        buffered_events = await ws_manager.finish_replay(sub, replay_last_seq)
        for event in buffered_events:
            await websocket.send_json(event)

        async def _send_live_events() -> None:
            while True:
                event = await sub.queue.get()
                if event.get("type") == "ball":
                    seq = int(event["seq"])
                    if seq > sub.last_sent_seq:
                        sub.last_sent_seq = seq
                        await websocket.send_json(event)
                else:
                    await websocket.send_json(event)

        sender_task = asyncio.create_task(_send_live_events())

        # Listen for client disconnect or incoming frames
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.debug("WebSocket connection closed for match %s.", matchId, exc_info=True)
    finally:
        if sender_task is not None and not sender_task.done():
            sender_task.cancel()
            with suppress(asyncio.CancelledError):
                await sender_task
        await ws_manager.unsubscribe(sub)
