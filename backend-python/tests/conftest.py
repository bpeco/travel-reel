import os

import pytest

# Set test env vars before importing app modules
os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-that-is-long-enough-for-hs256")
os.environ.setdefault("ANTHROPIC_API_KEY", "sk-ant-test-key")
os.environ.setdefault("GOOGLE_PLACES_API_KEY", "test-places-key")
os.environ.setdefault("ENV", "test")
os.environ.setdefault("INTERNAL_API_SECRET", "test-internal-secret-for-tests")


@pytest.fixture(autouse=True)
def reset_settings():
    """Reset settings cache for each test."""
    from app.config import reset_settings
    reset_settings()
    yield
    reset_settings()
