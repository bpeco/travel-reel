from pydantic_settings import BaseSettings

# Claude model for the agent, session summaries and guardrails
SCOUT_MODEL = "claude-haiku-5-5"


class Settings(BaseSettings):
    PORT: int = 3001
    ENV: str = "development"
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str
    SUPABASE_JWT_SECRET: str
    ANTHROPIC_API_KEY: str
    GOOGLE_PLACES_API_KEY: str
    INTERNAL_API_SECRET: str = ""

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()  # type: ignore[call-arg]
    return _settings


def reset_settings() -> None:
    """Reset cached settings (for testing)."""
    global _settings
    _settings = None
