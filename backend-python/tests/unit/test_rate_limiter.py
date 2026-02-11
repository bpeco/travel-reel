import time
from unittest.mock import patch

from app.agent.rate_limiter import RateLimiter


class TestRateLimiter:
    def test_allows_requests_within_limit(self):
        limiter = RateLimiter(window_ms=60_000, max_requests=3)
        for _ in range(3):
            result = limiter.check("user1")
            assert result.allowed is True

    def test_blocks_requests_over_limit(self):
        limiter = RateLimiter(window_ms=60_000, max_requests=3)
        for _ in range(3):
            limiter.check("user1")
        result = limiter.check("user1")
        assert result.allowed is False
        assert result.retry_after_ms is not None
        assert result.retry_after_ms > 0

    def test_different_users_independent(self):
        limiter = RateLimiter(window_ms=60_000, max_requests=2)
        limiter.check("user1")
        limiter.check("user1")
        assert limiter.check("user1").allowed is False
        assert limiter.check("user2").allowed is True

    def test_expired_entries_pruned(self):
        limiter = RateLimiter(window_ms=100, max_requests=1)
        limiter.check("user1")
        assert limiter.check("user1").allowed is False

        # Simulate time passing
        with patch("app.agent.rate_limiter.time") as mock_time:
            mock_time.time.return_value = time.time() + 0.2  # 200ms later
            result = limiter.check("user1")
            assert result.allowed is True

    def test_reset_user(self):
        limiter = RateLimiter(window_ms=60_000, max_requests=1)
        limiter.check("user1")
        assert limiter.check("user1").allowed is False
        limiter.reset("user1")
        assert limiter.check("user1").allowed is True

    def test_reset_all(self):
        limiter = RateLimiter(window_ms=60_000, max_requests=1)
        limiter.check("user1")
        limiter.check("user2")
        limiter.reset_all()
        assert limiter.check("user1").allowed is True
        assert limiter.check("user2").allowed is True

    def test_retry_after_ms_positive(self):
        limiter = RateLimiter(window_ms=60_000, max_requests=1)
        limiter.check("user1")
        result = limiter.check("user1")
        assert result.retry_after_ms is not None
        assert result.retry_after_ms >= 1
