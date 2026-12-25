from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ChatCreateRequest(BaseModel):
    """Request payload for POST /api/matches/{id}/chat."""

    text: str = Field(..., min_length=1, max_length=500)

    @field_validator("text")
    @classmethod
    def strip_and_validate_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Chat message cannot be empty.")
        if len(cleaned) > 500:
            raise ValueError("Chat message cannot exceed 500 characters.")
        return cleaned


class ChatMessageResponse(BaseModel):
    """Persisted fan chat message."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    match_id: str
    sender: str
    text: str
    moderation_status: str
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    """Paginated response for GET /api/matches/{id}/chat."""

    match_id: str
    messages: list[ChatMessageResponse]
    next_cursor: int | None = None
    has_more: bool = False
