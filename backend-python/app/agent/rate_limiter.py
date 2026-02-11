from __future__ import annotations

import time
from dataclasses import dataclass, field


@dataclass
class RateLimitResult:
    allowed: bool
    retry_after_ms: int | None = None


class RateLimiter:
    """In-memory sliding-window rate limiter. Zero dependencies."""

    def __init__(self, window_ms: int, max_requests: int) -> None:
        self._window_ms = window_ms
        self._max_requests = max_requests
        self._windows: dict[str, list[float]] = {}

    def check(self, user_id: str) -> RateLimitResult:
        now = time.time() * 1000  # ms
        cutoff = now - self._window_ms

        timestamps = self._windows.setdefault(user_id, [])

        # Prune expired entries
        while timestamps and timestamps[0] <= cutoff:
            timestamps.pop(0)

        if len(timestamps) >= self._max_requests:
            retry_after_ms = int(timestamps[0] + self._window_ms - now)
            return RateLimitResult(allowed=False, retry_after_ms=max(retry_after_ms, 1))

        timestamps.append(now)
        return RateLimitResult(allowed=True)

    def reset(self, user_id: str) -> None:
        self._windows.pop(user_id, None)

    def reset_all(self) -> None:
        self._windows.clear()


# Pre-configured instances
chat_rate_limiter = RateLimiter(60_000, 20)
search_places_rate_limiter = RateLimiter(60_000, 10)
mutation_rate_limiter = RateLimiter(60_000, 15)
