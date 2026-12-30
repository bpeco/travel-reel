"""Claude client for the Scout AI agent."""

from __future__ import annotations

from langchain_anthropic import ChatAnthropic

from app.config import SCOUT_MODEL, get_settings


def create_llm(max_tokens: int, *, thinking: bool = True) -> ChatAnthropic:
    """Build a Claude chat model.

    Thinking counts toward max_tokens, so turn it off for short, simple answers.
    Read replies with `message.text`: `message.content` is a list when Claude thinks first.
    """
    return ChatAnthropic(
        model=SCOUT_MODEL,
        api_key=get_settings().ANTHROPIC_API_KEY,
        max_tokens=max_tokens,
        thinking=None if thinking else {"type": "disabled"},
    )
