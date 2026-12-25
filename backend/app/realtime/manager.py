import asyncio
from dataclasses import dataclass, field
import logging
from typing import Any, Protocol

from app.models.match import Ball

logger = logging.getLogger(__name__)


def ball_to_ws_event(ball: Ball) -> dict[str, Any]:
    """Serialize a persisted Ball ORM row into the Phase 3 WebSocket JSON contract."""
    return {
        "type": "ball",
        "seq": ball.seq,
        "match_id": ball.match_id,
        "innings": ball.innings,
        "over_number": ball.over_number,
        "ball_number": ball.ball_number,
        "runs_batter": ball.runs_batter,
        "extras": ball.extras,
        "total_runs": ball.total_runs,
        "wicket": ball.wicket,
    }


class PubSubBackend(Protocol):
    """Modular Pub/Sub interface allowing Redis Pub/Sub to be plugged in for multi-worker scale."""

    async def publish(self, match_id: str, event: dict[str, Any]) -> None: ...


@dataclass(slots=True, eq=False)
class ClientSubscription:
    """Per-client subscription state supporting race-free replay + live buffering."""

    match_id: str
    queue: asyncio.Queue[dict[str, Any]] = field(default_factory=asyncio.Queue)
    buffering: bool = True
    buffer: list[dict[str, Any]] = field(default_factory=list)
    last_sent_seq: int = 0


class MatchConnectionManager:
    """Manages WebSocket subscriptions per match ID with non-blocking broadcast and replay buffering."""

    def __init__(self) -> None:
        self._subscribers: dict[str, set[ClientSubscription]] = {}
        self._lock = asyncio.Lock()
        self._pubsub: PubSubBackend | None = None

    def set_pubsub_backend(self, backend: PubSubBackend) -> None:
        """Attach an external Pub/Sub backend (e.g. Redis) for multi-instance fanout."""
        self._pubsub = backend

    async def subscribe(self, match_id: str, since_seq: int = 0) -> ClientSubscription:
        """Register a client subscription in buffering mode BEFORE database replay."""
        sub = ClientSubscription(match_id=match_id, last_sent_seq=since_seq)
        async with self._lock:
            self._subscribers.setdefault(match_id, set()).add(sub)
        return sub

    async def unsubscribe(self, sub: ClientSubscription) -> None:
        """Remove a disconnected client subscription and clean up empty match sets."""
        async with self._lock:
            subs = self._subscribers.get(sub.match_id)
            if subs is not None:
                subs.discard(sub)
                if not subs:
                    self._subscribers.pop(sub.match_id, None)

    async def finish_replay(
        self, sub: ClientSubscription, replay_last_seq: int
    ) -> list[dict[str, Any]]:
        """Atomically transition a client from replay buffering to live queue delivery.

        Returns any buffered live events with seq > replay_last_seq, sorted by seq,
        deduplicated against what was already replayed from PostgreSQL.
        """
        async with self._lock:
            sub.last_sent_seq = max(sub.last_sent_seq, replay_last_seq)
            buffered = list(sub.buffer)
            sub.buffer.clear()
            sub.buffering = False

            ball_events = sorted(
                (ev for ev in buffered if ev.get("type") == "ball"),
                key=lambda ev: int(ev["seq"]),
            )
            other_events = [ev for ev in buffered if ev.get("type") != "ball"]

            to_send: list[dict[str, Any]] = []
            for event in ball_events:
                seq = int(event["seq"])
                if seq > sub.last_sent_seq:
                    sub.last_sent_seq = seq
                    to_send.append(event)
            to_send.extend(other_events)
            return to_send

    async def publish_event(self, match_id: str, event: dict[str, Any]) -> None:
        """Publish an event to all subscribers of `match_id` without blocking on slow sockets."""
        if self._pubsub is not None:
            await self._pubsub.publish(match_id, event)

        async with self._lock:
            subs = list(self._subscribers.get(match_id, ()))
            for sub in subs:
                if sub.buffering:
                    sub.buffer.append(event)
                else:
                    sub.queue.put_nowait(event)

    async def publish_ball(self, ball: Ball) -> None:
        """Serialize a committed Ball ORM row and broadcast it to match subscribers."""
        await self.publish_event(ball.match_id, ball_to_ws_event(ball))

    def subscriber_count(self, match_id: str) -> int:
        """Return the current number of active subscribers for a match."""
        return len(self._subscribers.get(match_id, ()))


ws_manager = MatchConnectionManager()
