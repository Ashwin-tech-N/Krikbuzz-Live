import asyncio
from datetime import datetime, timezone
import json
import logging
from typing import Any, Callable, Protocol

from fastapi import HTTPException, status
from pywebpush import WebPushException, webpush
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.match import Ball, InningsScore, Match
from app.models.notification import (
    MatchNotificationPreference,
    PushSubscription,
    SentWicketNotification,
)
from app.schemas.notification import (
    MatchPreferenceItem,
    NotificationStatusResponse,
    PushSubscribeRequest,
)
from app.services.match_service import get_match_or_404

logger = logging.getLogger(__name__)


class PushDeliveryProvider(Protocol):
    """Abstraction over Web Push delivery (pywebpush in production, mocked in tests)."""

    def send(self, subscription: PushSubscription, payload: dict[str, Any]) -> None: ...


class ExpiredSubscriptionError(Exception):
    """Raised when the push service returns 404 or 410 for an expired endpoint."""


class PyWebPushProvider:
    """Standards-based Web Push sender using VAPID authentication via pywebpush."""

    def send(self, subscription: PushSubscription, payload: dict[str, Any]) -> None:
        settings = get_settings()
        if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Web Push VAPID keys are not configured on the server.",
            )

        try:
            webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": {
                        "p256dh": subscription.p256dh,
                        "auth": subscription.auth,
                    },
                },
                data=json.dumps(payload),
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_CLAIMS_SUB},
                timeout=5,
            )
        except WebPushException as exc:
            resp_status = getattr(exc.response, "status_code", None)
            if resp_status in (404, 410):
                raise ExpiredSubscriptionError(str(exc)) from exc
            raise


_default_push_provider = PyWebPushProvider()


def get_push_provider() -> PushDeliveryProvider:
    """FastAPI dependency returning the active PushDeliveryProvider."""
    return _default_push_provider


def subscribe_user(
    db: Session,
    *,
    user_id: int,
    payload: PushSubscribeRequest,
) -> PushSubscription:
    """Save or update a browser push subscription and enable requested match preferences."""
    existing = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint)
    )
    if existing is not None:
        existing.user_id = user_id
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        sub = existing
    else:
        sub = PushSubscription(
            user_id=user_id,
            endpoint=payload.endpoint,
            p256dh=payload.keys.p256dh,
            auth=payload.keys.auth,
        )
        db.add(sub)

    for match_id in payload.match_ids:
        match = db.get(Match, match_id)
        if match is None:
            continue
        pref = db.scalar(
            select(MatchNotificationPreference).where(
                MatchNotificationPreference.user_id == user_id,
                MatchNotificationPreference.match_id == match_id,
            )
        )
        if pref is None:
            db.add(
                MatchNotificationPreference(
                    user_id=user_id,
                    match_id=match_id,
                    enabled=True,
                )
            )
        else:
            pref.enabled = True

    db.commit()
    db.refresh(sub)
    return sub


def unsubscribe_user(
    db: Session,
    *,
    user_id: int,
    endpoint: str | None = None,
) -> int:
    """Remove push subscription(s) belonging to the authenticated user."""
    stmt = select(PushSubscription).where(PushSubscription.user_id == user_id)
    if endpoint:
        stmt = stmt.where(PushSubscription.endpoint == endpoint)

    subs = list(db.scalars(stmt).all())
    for sub in subs:
        db.delete(sub)
    db.commit()
    return len(subs)


def set_match_preference(
    db: Session,
    *,
    user_id: int,
    match_id: str,
    enabled: bool,
) -> MatchNotificationPreference:
    """Enable or disable wicket push notifications for a specific match."""
    get_match_or_404(db, match_id)
    pref = db.scalar(
        select(MatchNotificationPreference).where(
            MatchNotificationPreference.user_id == user_id,
            MatchNotificationPreference.match_id == match_id,
        )
    )
    if pref is None:
        pref = MatchNotificationPreference(
            user_id=user_id,
            match_id=match_id,
            enabled=enabled,
        )
        db.add(pref)
    else:
        pref.enabled = enabled
    db.commit()
    db.refresh(pref)
    return pref


def get_notification_status(db: Session, *, user_id: int) -> NotificationStatusResponse:
    """Return subscription status and per-match notification preferences."""
    settings = get_settings()
    sub_count = len(
        list(
            db.scalars(
                select(PushSubscription).where(PushSubscription.user_id == user_id)
            ).all()
        )
    )
    matches = list(db.scalars(select(Match).order_by(Match.created_at.asc())).all())
    prefs = {
        p.match_id: p.enabled
        for p in db.scalars(
            select(MatchNotificationPreference).where(
                MatchNotificationPreference.user_id == user_id
            )
        ).all()
    }

    pref_items = [
        MatchPreferenceItem(
            match_id=m.id,
            match_name=m.name,
            enabled=prefs.get(m.id, False),
        )
        for m in matches
    ]

    return NotificationStatusResponse(
        enabled=sub_count > 0,
        subscription_count=sub_count,
        vapid_configured=bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY),
        preferences=pref_items,
    )


def _deliver_to_subscriptions(
    db: Session,
    subscriptions: list[PushSubscription],
    payload: dict[str, Any],
    provider: PushDeliveryProvider,
) -> tuple[int, int]:
    """Send payload to subscriptions, deleting expired (404/410) endpoints."""
    sent = 0
    removed = 0
    for sub in subscriptions:
        try:
            provider.send(sub, payload)
            sent += 1
        except ExpiredSubscriptionError:
            db.delete(sub)
            removed += 1
        except HTTPException:
            raise
        except Exception:
            logger.warning(
                "Web Push delivery failed for subscription id=%s.", sub.id, exc_info=True
            )
    if removed > 0:
        db.commit()
    return sent, removed


def send_test_notification(
    db: Session,
    *,
    user_id: int,
    provider: PushDeliveryProvider,
) -> dict[str, int]:
    """Send a test push notification to the authenticated user's subscriptions."""
    subs = list(
        db.scalars(
            select(PushSubscription).where(PushSubscription.user_id == user_id)
        ).all()
    )
    if not subs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active push subscription found for your account.",
        )

    payload = {
        "title": "Krikbuzz Live – Test Notification",
        "body": "Wicket push alerts are active and working for your browser.",
        "match_id": "demo",
        "url": "/match/demo",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    sent, removed = _deliver_to_subscriptions(db, subs, payload, provider)
    return {"sent": sent, "removed_expired": removed}


def dispatch_wicket_notifications_sync(
    db: Session,
    *,
    ball_id: int,
    provider: PushDeliveryProvider,
) -> int:
    """Inspect a persisted Ball; if it is a wicket, notify opted-in match subscribers once."""
    ball = db.get(Ball, ball_id)
    if ball is None or not ball.wicket:
        return 0

    event_key = f"{ball.match_id}:{ball.seq}"
    ledger_entry = SentWicketNotification(
        event_key=event_key,
        match_id=ball.match_id,
        seq=ball.seq,
    )
    db.add(ledger_entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return 0

    match = db.get(Match, ball.match_id)
    if match is None:
        return 0

    score = db.scalar(
        select(InningsScore).where(
            InningsScore.match_id == ball.match_id,
            InningsScore.innings == ball.innings,
        )
    )
    batting_team = match.team_a if ball.innings % 2 == 1 else match.team_b
    score_str = f"{score.total_runs}/{score.wickets}" if score else "0/1"
    overs_str = score.overs if score else f"{ball.over_number}.{ball.ball_number}"

    subs = list(
        db.scalars(
            select(PushSubscription)
            .join(
                MatchNotificationPreference,
                MatchNotificationPreference.user_id == PushSubscription.user_id,
            )
            .where(
                MatchNotificationPreference.match_id == ball.match_id,
                MatchNotificationPreference.enabled.is_(True),
            )
        ).all()
    )
    if not subs:
        return 0

    payload = {
        "title": "WICKET! – Krikbuzz Live",
        "body": (
            f"{batting_team} have lost another wicket! {ball.batter} "
            f"({ball.wicket_type or 'out'}) — {score_str} ({overs_str} ov). "
            f"Check the live scoreboard for updated match details."
        ),
        "match_id": match.id,
        "match_name": match.name,
        "batting_team": batting_team,
        "batter": ball.batter,
        "wicket_type": ball.wicket_type or "out",
        "score": score_str,
        "overs": overs_str,
        "seq": ball.seq,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "url": f"/match/{match.id}",
    }
    sent, _ = _deliver_to_subscriptions(db, subs, payload, provider)
    return sent


async def notify_wicket_async(
    ball_id: int,
    session_factory: Callable[[], Session],
    provider: PushDeliveryProvider | None = None,
) -> None:
    """Run wicket notification dispatch asynchronously without blocking live scoring."""
    active_provider = provider or get_push_provider()

    def _run() -> None:
        db = session_factory()
        try:
            dispatch_wicket_notifications_sync(
                db, ball_id=ball_id, provider=active_provider
            )
        except Exception:
            logger.warning(
                "Async wicket notification failed for ball_id=%s.",
                ball_id,
                exc_info=True,
            )
        finally:
            db.close()

    await asyncio.to_thread(_run)


def schedule_wicket_notification(
    ball_id: int,
    session_factory: Callable[[], Session],
    provider: PushDeliveryProvider | None = None,
) -> asyncio.Task[None]:
    """Schedule non-blocking wicket push notification on the running event loop."""
    return asyncio.create_task(
        notify_wicket_async(
            ball_id=ball_id,
            session_factory=session_factory,
            provider=provider,
        ),
        name=f"wicket-push-ball-{ball_id}",
    )
