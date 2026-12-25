from dataclasses import dataclass
import logging
import re
from typing import Protocol

from fastapi import HTTPException, status

logger = logging.getLogger(__name__)

_BLOCKED_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(hate|abuse|abusive|kill|murder|threat|threaten|die|slur)\b", re.IGNORECASE),
    re.compile(r"\b(idiot|moron|trash|scum|stupid\s+fan)\b", re.IGNORECASE),
)


@dataclass(frozen=True, slots=True)
class ModerationResult:
    """Outcome of local rule-based content moderation."""

    allowed: bool
    reason: str | None = None


class ModerationProvider(Protocol):
    """Pluggable moderation provider interface."""

    async def moderate(self, text: str) -> ModerationResult: ...


class LocalModerationProvider:
    """Deterministic local rule-based moderation provider (zero external API calls)."""

    async def moderate(self, text: str) -> ModerationResult:
        for pattern in _BLOCKED_PATTERNS:
            if pattern.search(text):
                return ModerationResult(
                    allowed=False,
                    reason="Message contains abusive, hateful, or threatening language.",
                )
        return ModerationResult(allowed=True, reason="Acceptable cricket discussion")


class ModerationService:
    """High-level moderation orchestrator enforcing fail-closed policy."""

    def __init__(self, provider: ModerationProvider) -> None:
        self.provider = provider

    async def ensure_message_allowed(self, text: str) -> None:
        """Moderate message text; raise HTTP 422 if blocked or HTTP 503 on provider failure."""
        try:
            result = await self.provider.moderate(text)
        except HTTPException:
            raise
        except Exception:
            logger.exception("Moderation provider failed.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Chat moderation service is temporarily unavailable.",
            )

        if not result.allowed:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Message was blocked by chat moderation.",
            )


_default_moderation_service = ModerationService(LocalModerationProvider())


def get_moderation_service() -> ModerationService:
    """FastAPI dependency returning the active ModerationService."""
    return _default_moderation_service
