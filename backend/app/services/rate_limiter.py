from collections import deque
from threading import Lock
import time
from typing import Protocol

from fastapi import HTTPException, status


class RateLimiter(Protocol):
    """Modular rate limiter interface (swappable with Redis sliding window)."""

    def check_and_consume(self, key: str) -> None: ...


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self, max_requests: int = 5, window_seconds: float = 10.0) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = {}
        self._lock = Lock()

    def check_and_consume(self, key: str) -> None:
        """Record a request timestamp or raise HTTP 429 if limit is exceeded."""
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            timestamps = self._buckets.setdefault(key, deque())
            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()

            if len(timestamps) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Rate limit exceeded. Maximum {self.max_requests} messages "
                        f"every {int(self.window_seconds)} seconds."
                    ),
                )

            timestamps.append(now)

    def reset(self) -> None:
        """Clear all tracked rate-limit buckets (used in tests)."""
        with self._lock:
            self._buckets.clear()


chat_rate_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=10.0)
