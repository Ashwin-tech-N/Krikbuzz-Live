from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import require_fan_or_admin
from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.notification import (
    MatchPreferenceUpdateRequest,
    NotificationStatusResponse,
    PushSubscribeRequest,
    PushUnsubscribeRequest,
    VapidPublicKeyResponse,
)
from app.services.notification_service import (
    PushDeliveryProvider,
    get_notification_status,
    get_push_provider,
    send_test_notification,
    set_match_preference,
    subscribe_user,
    unsubscribe_user,
)

router = APIRouter(prefix="/notifications", tags=["Push Notifications"])


@router.get("/vapid-public-key", response_model=VapidPublicKeyResponse)
def read_vapid_public_key() -> VapidPublicKeyResponse:
    """Return the public VAPID key (never exposes the private key)."""
    settings = get_settings()
    if not settings.VAPID_PUBLIC_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push notifications are not configured on the server.",
        )
    return VapidPublicKeyResponse(public_key=settings.VAPID_PUBLIC_KEY)


@router.post("/subscribe", status_code=status.HTTP_201_CREATED)
def subscribe_notifications(
    payload: PushSubscribeRequest,
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Save the authenticated user's browser push subscription."""
    sub = subscribe_user(db, user_id=current_user.id, payload=payload)
    return {"status": "subscribed", "subscription_id": sub.id}


@router.post("/unsubscribe", status_code=status.HTTP_200_OK)
def unsubscribe_notifications(
    payload: PushUnsubscribeRequest = PushUnsubscribeRequest(),
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Remove the authenticated user's browser push subscription(s)."""
    removed = unsubscribe_user(db, user_id=current_user.id, endpoint=payload.endpoint)
    return {"status": "unsubscribed", "removed": removed}


@router.get("/status", response_model=NotificationStatusResponse)
def notification_status(
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> NotificationStatusResponse:
    """Return whether push notifications are enabled and per-match preferences."""
    return get_notification_status(db, user_id=current_user.id)


@router.put("/preferences/{match_id}")
def update_match_notification_preference(
    match_id: str,
    payload: MatchPreferenceUpdateRequest,
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Enable or disable wicket push notifications for a specific match."""
    pref = set_match_preference(
        db,
        user_id=current_user.id,
        match_id=match_id,
        enabled=payload.enabled,
    )
    return {"match_id": pref.match_id, "enabled": pref.enabled}


@router.post("/test")
def trigger_test_notification(
    current_user: User = Depends(require_fan_or_admin),
    db: Session = Depends(get_db),
    provider: PushDeliveryProvider = Depends(get_push_provider),
) -> dict:
    """Send a test push notification to the authenticated user's subscription."""
    result = send_test_notification(db, user_id=current_user.id, provider=provider)
    return {"status": "sent", **result}
