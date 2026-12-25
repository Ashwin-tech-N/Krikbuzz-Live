from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_fan_or_admin
from app.db.session import get_db
from app.models.user import User
from app.realtime.manager import ws_manager
from app.schemas.chat import (
    ChatCreateRequest,
    ChatHistoryResponse,
    ChatMessageResponse,
)
from app.services.chat_service import (
    delete_chat_message,
    get_paginated_chat_history,
    save_approved_chat_message,
)
from app.services.match_service import get_match_or_404
from app.services.moderation_service import ModerationService, get_moderation_service
from app.services.rate_limiter import chat_rate_limiter

router = APIRouter(tags=["Fan Chat"])


@router.post(
    "/matches/{match_id}/chat",
    response_model=ChatMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def post_match_chat_message(
    match_id: str,
    payload: ChatCreateRequest,
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
    moderation: ModerationService = Depends(get_moderation_service),
) -> ChatMessageResponse:
    """Validate, rate-limit, AI-moderate, persist, and broadcast a fan chat message."""
    get_match_or_404(db, match_id)
    chat_rate_limiter.check_and_consume(f"user:{current_user.id}")
    await moderation.ensure_message_allowed(payload.text)

    saved = save_approved_chat_message(
        db,
        match_id=match_id,
        user=current_user,
        text=payload.text,
    )

    await ws_manager.publish_event(
        match_id,
        {
            "type": "chat_message",
            "message": {
                "id": saved.id,
                "match_id": saved.match_id,
                "sender": saved.sender,
                "text": saved.text,
                "created_at": saved.created_at.isoformat(),
            },
        },
    )

    return saved


@router.get(
    "/matches/{match_id}/chat",
    response_model=ChatHistoryResponse,
    status_code=status.HTTP_200_OK,
)
def list_match_chat_history(
    match_id: str,
    limit: int = Query(default=20, ge=1, le=100),
    cursor: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> ChatHistoryResponse:
    """Return paginated chat history for a match sorted by creation time."""
    return get_paginated_chat_history(
        db,
        match_id=match_id,
        limit=limit,
        cursor=cursor,
    )


@router.delete(
    "/matches/{match_id}/chat/{message_id}",
    status_code=status.HTTP_200_OK,
)
async def remove_match_chat_message(
    match_id: str,
    message_id: int,
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a chat message owned by the authenticated user (or Admin)."""
    delete_chat_message(
        db,
        match_id=match_id,
        message_id=message_id,
        current_user=current_user,
    )

    await ws_manager.publish_event(
        match_id,
        {
            "type": "chat_message_deleted",
            "match_id": match_id,
            "message_id": message_id,
        },
    )

    return {"status": "deleted", "message_id": message_id}
