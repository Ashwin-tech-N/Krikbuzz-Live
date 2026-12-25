from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.chat import ChatMessage
from app.models.user import User, UserRole
from app.schemas.chat import ChatHistoryResponse, ChatMessageResponse
from app.services.match_service import get_match_or_404


def save_approved_chat_message(
    db: Session,
    *,
    match_id: str,
    user: User,
    text: str,
) -> ChatMessageResponse:
    """Persist an approved chat message associated with the authenticated user."""
    message = ChatMessage(
        match_id=match_id,
        user_id=user.id,
        text=text,
        moderation_status="approved",
    )
    db.add(message)
    db.commit()
    db.refresh(message)

    return ChatMessageResponse(
        id=message.id,
        match_id=message.match_id,
        sender=user.name,
        text=message.text,
        moderation_status=message.moderation_status,
        created_at=message.created_at,
    )


def get_paginated_chat_history(
    db: Session,
    *,
    match_id: str,
    limit: int = 20,
    cursor: int | None = None,
) -> ChatHistoryResponse:
    """Return cursor-paginated chat history sorted by creation time ascending."""
    get_match_or_404(db, match_id)

    stmt = (
        select(ChatMessage, User.name.label("sender_name"))
        .join(User, User.id == ChatMessage.user_id)
        .where(ChatMessage.match_id == match_id)
    )
    if cursor is not None:
        stmt = stmt.where(ChatMessage.id > cursor)

    stmt = stmt.order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc()).limit(
        limit + 1
    )

    rows = db.execute(stmt).all()
    has_more = len(rows) > limit
    page_rows = rows[:limit]

    messages = [
        ChatMessageResponse(
            id=row.ChatMessage.id,
            match_id=row.ChatMessage.match_id,
            sender=row.sender_name,
            text=row.ChatMessage.text,
            moderation_status=row.ChatMessage.moderation_status,
            created_at=row.ChatMessage.created_at,
        )
        for row in page_rows
    ]

    next_cursor = messages[-1].id if has_more and messages else None
    return ChatHistoryResponse(
        match_id=match_id,
        messages=messages,
        next_cursor=next_cursor,
        has_more=has_more,
    )


def delete_chat_message(
    db: Session,
    *,
    match_id: str,
    message_id: int,
    current_user: User,
) -> None:
    """Delete a persisted chat message if owned by current_user (or Admin)."""
    get_match_or_404(db, match_id)
    message = db.scalar(
        select(ChatMessage).where(
            ChatMessage.id == message_id,
            ChatMessage.match_id == match_id,
        )
    )
    if message is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat message not found.",
        )

    if message.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own chat messages.",
        )

    db.delete(message)
    db.commit()
