from pydantic import BaseModel, Field


class PushKeysSchema(BaseModel):
    """Browser PushSubscription keys."""

    p256dh: str = Field(..., min_length=1, max_length=255)
    auth: str = Field(..., min_length=1, max_length=255)


class PushSubscribeRequest(BaseModel):
    """Payload for POST /api/notifications/subscribe."""

    endpoint: str = Field(..., min_length=10, max_length=1024)
    keys: PushKeysSchema
    match_ids: list[str] = Field(default_factory=lambda: ["demo"])


class PushUnsubscribeRequest(BaseModel):
    """Payload for POST /api/notifications/unsubscribe."""

    endpoint: str | None = Field(default=None, max_length=1024)


class MatchPreferenceUpdateRequest(BaseModel):
    """Payload for PUT /api/notifications/preferences/{match_id}."""

    enabled: bool


class MatchPreferenceItem(BaseModel):
    match_id: str
    match_name: str
    enabled: bool


class NotificationStatusResponse(BaseModel):
    """Response for GET /api/notifications/status."""

    enabled: bool
    subscription_count: int
    vapid_configured: bool
    preferences: list[MatchPreferenceItem]


class VapidPublicKeyResponse(BaseModel):
    """Response for GET /api/notifications/vapid-public-key."""

    public_key: str
