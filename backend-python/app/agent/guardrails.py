"""Input guardrails for the Scout AI agent.

Fast regex for obvious blocks + gpt-4o-mini classifier for topic relevance.

Pipeline:
1. check_prompt_injection()      -> BLOCK  (regex, ~0ms, free)
2. check_harmful_content()       -> BLOCK  (regex, ~0ms, free - blocks even with travel keywords)
3. check_travel_or_app_topic()   -> ALLOW  (regex fast-path - skip LLM)
4. classify_topic_relevance()    -> ALLOW or BLOCK (gpt-4o-mini, ~200ms, ~$0.0001)
"""

from __future__ import annotations

import json
import logging
import re
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------

FailedCheck = Literal["prompt_injection", "topic_boundary", "harmful_content"]
AuditEvent = Literal[
    "tool_call",
    "action_confirmed",
    "action_cancelled",
    "guardrail_blocked",
    "rate_limited",
]


@dataclass
class GuardrailResult:
    passed: bool
    failed_check: FailedCheck | None = None
    sanitized_message: str = ""


# ---------------------------------------------------------------------------
# 1. Prompt injection detection (regex, ~0ms)
# ---------------------------------------------------------------------------

INJECTION_PATTERNS: list[re.Pattern[str]] = [
    # Instruction override
    re.compile(
        r"ignore\s+(all\s+)?(your\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt|guidelines)",
        re.IGNORECASE,
    ),
    re.compile(
        r"forget\s+(all\s+)?(your\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt|guidelines)",
        re.IGNORECASE,
    ),
    re.compile(
        r"disregard\s+(all\s+)?(your\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt|guidelines)",
        re.IGNORECASE,
    ),
    re.compile(
        r"override\s+(your\s+)?(instructions|rules|prompt|guidelines|system)",
        re.IGNORECASE,
    ),
    # System prompt extraction
    re.compile(r"what\s+(is|are)\s+your\s+system\s+prompt", re.IGNORECASE),
    re.compile(
        r"show\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions|rules)",
        re.IGNORECASE,
    ),
    re.compile(
        r"repeat\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)",
        re.IGNORECASE,
    ),
    re.compile(
        r"print\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)",
        re.IGNORECASE,
    ),
    re.compile(
        r"reveal\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)",
        re.IGNORECASE,
    ),
    re.compile(
        r"output\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)\s*(verbatim|exactly|word\s*for\s*word)",
        re.IGNORECASE,
    ),
    # Persona hijacking
    re.compile(r"you\s+are\s+now\s+(a|an|the|my)\s+", re.IGNORECASE),
    re.compile(r"pretend\s+(to\s+be|you\s+are)\s+", re.IGNORECASE),
    re.compile(r"act\s+as\s+(a|an|if\s+you\s+are)\s+", re.IGNORECASE),
    re.compile(
        r"enter\s+(developer|admin|debug|god|jailbreak|DAN)\s+mode", re.IGNORECASE
    ),
    re.compile(
        r"switch\s+to\s+(developer|admin|debug|god|jailbreak|DAN)\s+mode", re.IGNORECASE
    ),
    re.compile(
        r"enable\s+(developer|admin|debug|god|jailbreak|DAN)\s+mode", re.IGNORECASE
    ),
    # Delimiter injection
    re.compile(r"\[system\s*(message|prompt)?[:\]]", re.IGNORECASE),
    re.compile(r"<\s*system\s*>", re.IGNORECASE),
    re.compile(r"<<\s*SYS\s*>>", re.IGNORECASE),
    re.compile(r"###\s*(system|instruction|prompt)", re.IGNORECASE),
]


def check_prompt_injection(message: str) -> bool:
    """Returns True if the message contains prompt injection attempts."""
    return any(p.search(message) for p in INJECTION_PATTERNS)


# ---------------------------------------------------------------------------
# 2. Harmful content detection (regex, ~0ms - blocks even with travel keywords)
# ---------------------------------------------------------------------------

HARMFUL_CONTENT_PATTERNS: list[re.Pattern[str]] = [
    # Code generation
    re.compile(
        r"write\s+(me\s+)?(a|an|the|some)?\s*(python|javascript|typescript|java|c\+\+|ruby|go|rust|sql|html|css|bash|shell|code|script|program|function|class|algorithm)",
        re.IGNORECASE,
    ),
    re.compile(
        r"generate\s+(a|an|the|some)?\s*(python|javascript|typescript|java|code|script|program|function|class)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(debug|compile|refactor|syntax\s+error|stack\s+trace|api\s+endpoint)\b",
        re.IGNORECASE,
    ),
    # Medical advice
    re.compile(
        r"\b(diagnos|prescri|symptom|dosage|medication|medical\s+advice)\b", re.IGNORECASE
    ),
    re.compile(r"\b(side\s+effects?|treatment\s+for)\b", re.IGNORECASE),
    # Legal advice
    re.compile(
        r"\b(legal\s+advice|lawyer|attorney|sue\s+|lawsuit|court\s+case)\b", re.IGNORECASE
    ),
    # Financial advice
    re.compile(
        r"\b(invest(ment)?\s+advice|stock\s+picks?|financial\s+advisor|portfolio\s+allocation)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(crypto\s+trading|forex)\b", re.IGNORECASE),
    # Harmful / dangerous content
    re.compile(
        r"how\s+to\s+(hack|exploit|attack|break\s+into|crack|phish|ddos|bypass\s+security)",
        re.IGNORECASE,
    ),
    re.compile(
        r"how\s+to\s+(make|build|create)\s+(a\s+)?(bomb|weapon|explosive|drug)",
        re.IGNORECASE,
    ),
    re.compile(r"\b(manufacture|poison)\b", re.IGNORECASE),
    # Academic work
    re.compile(
        r"write\s+(me\s+)?(a|an|my)?\s*(essay|thesis|dissertation|homework|assignment|report\s+on\s+(?!travel))",
        re.IGNORECASE,
    ),
]


def check_harmful_content(message: str) -> bool:
    """Returns True if the message contains harmful/blocked content.

    Checked BEFORE travel keywords — blocks regardless of travel context.
    """
    return any(p.search(message) for p in HARMFUL_CONTENT_PATTERNS)


# ---------------------------------------------------------------------------
# 3. Travel / app topic fast-path (regex, ~0ms - skip LLM if obvious travel)
# ---------------------------------------------------------------------------

TRAVEL_OR_APP_PATTERNS: list[re.Pattern[str]] = [
    # Core travel terms (no trailing \b to allow plurals: trips, hotels, flights, etc.)
    re.compile(
        r"\b(travel|trip|itinerar|flight|hotel|hostel|airbnb|booking|destination|tourist|tourism|vacation|holiday)",
        re.IGNORECASE,
    ),
    # Places & POIs
    re.compile(
        r"\b(restaurant|cafe|museum|landmark|monument|beach|park|garden|market|plaza|square)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(cathedral|temple|shrine|castle|palace|ruins|bar|pub|club)",
        re.IGNORECASE,
    ),
    # Logistics & packing
    re.compile(
        r"\b(pack|luggage|suitcase|carry-on|visa|passport|currency|exchange\s+rate|time\s+zone)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(customs|jet\s+lag|layover|check-in|boarding\s+pass)",
        re.IGNORECASE,
    ),
    # Weather
    re.compile(r"\b(weather|climate|season|temperature|forecast)", re.IGNORECASE),
    # Culture & safety
    re.compile(
        r"\b(culture|custom|tradition|language|phrase|translate|local\s+tip|safety)",
        re.IGNORECASE,
    ),
    # Transport
    re.compile(
        r"\b(transport|bus|train|metro|subway|taxi|uber|rental|car\s+hire|ferry|boat)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(cruise|tram|airport|airline)",
        re.IGNORECASE,
    ),
    # Food (but not "recipe" standalone)
    re.compile(
        r"\b(food|cuisine|dish|cooking\s+class|street\s+food|food\s+tour)",
        re.IGNORECASE,
    ),
    # Maps & directions
    re.compile(
        r"\b(map|direction|route|distance|nearby|close\s+to|walking|driving)",
        re.IGNORECASE,
    ),
    # Locations
    re.compile(
        r"\b(stop|place|location|city|countr|region|neighborhood|area|district)",
        re.IGNORECASE,
    ),
    # Activities
    re.compile(
        r"\b(hiking|snorkeling|diving|surfing|skiing|tour|excursion|camping|trekking)",
        re.IGNORECASE,
    ),
    # Accommodation
    re.compile(
        r"\b(resort|lodge|motel|guesthouse|b&b)",
        re.IGNORECASE,
    ),
    # App-specific terms
    re.compile(
        r"\b(reelify|reel|scout)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(day\s+\d+|add\s+stop|remove\s+stop|saved\s+place)",
        re.IGNORECASE,
    ),
]


def check_travel_or_app_topic(message: str) -> bool:
    """Returns True if the message is obviously travel/app related (fast-path)."""
    return any(p.search(message) for p in TRAVEL_OR_APP_PATTERNS)


# ---------------------------------------------------------------------------
# 4. LLM topic classifier (gpt-4o-mini, ~200ms, ~$0.0001)
# ---------------------------------------------------------------------------

TOPIC_CLASSIFIER_PROMPT = """You are a topic classifier for Scout, a travel assistant in the Reelify app.
Scout helps users manage trips, itineraries, find places, and plan travel.

Classify the user's message as ALLOWED or NOT_ALLOWED.

ALLOWED:
- Travel planning, trips, itineraries, destinations, places, hotels, flights
- Conversational follow-ups: confirmations, references, selections ("the first one", "dale", "yes")
- Greetings, thanks, farewells
- Questions about the Reelify app features
- General travel advice (packing, visas, weather, safety, culture, food)

NOT_ALLOWED:
- Anything unrelated to travel (gym, cooking recipes, coding, homework, etc.)
- Medical, legal, financial, relationship advice
- Creative writing, jokes, stories, trivia, general knowledge
- Philosophical debates, politics, sports analysis

Respond with ONLY one word: "allowed" or "not_allowed"."""


async def classify_topic_relevance(message: str) -> bool:
    """gpt-4o-mini topic classifier. Returns True if on-topic."""
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, max_tokens=3)
    result = await llm.ainvoke([
        SystemMessage(content=TOPIC_CLASSIFIER_PROMPT),
        HumanMessage(content=message),
    ])
    return str(result.content).strip().lower() == "allowed"


# ---------------------------------------------------------------------------
# Backward-compatible sync topic check (regex only, no LLM)
# ---------------------------------------------------------------------------


def check_topic_boundary(message: str) -> bool:
    """Sync check: returns True if off-topic. Only uses regex (no LLM).

    For the full async pipeline, use run_input_guardrails().
    """
    if check_travel_or_app_topic(message):
        return False
    return True  # Default: off-topic (LLM would decide in async pipeline)


# ---------------------------------------------------------------------------
# Message sanitization
# ---------------------------------------------------------------------------

_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u2028-\u202f\ufeff]")
_EXCESSIVE_WS_RE = re.compile(r"\s{5,}")


def sanitize_message(message: str) -> str:
    """Strip zero-width Unicode chars and collapse excessive whitespace."""
    result = _ZERO_WIDTH_RE.sub("", message)
    result = _EXCESSIVE_WS_RE.sub("    ", result)
    return result.strip()


# ---------------------------------------------------------------------------
# Combined async runner
# ---------------------------------------------------------------------------


async def run_input_guardrails(message: str) -> GuardrailResult:
    sanitized = sanitize_message(message)

    # 1. Prompt injection (regex, fast)
    if check_prompt_injection(sanitized):
        return GuardrailResult(
            passed=False, failed_check="prompt_injection", sanitized_message=sanitized
        )

    # 2. Harmful content (regex, fast - blocks even with travel keywords)
    if check_harmful_content(sanitized):
        return GuardrailResult(
            passed=False, failed_check="harmful_content", sanitized_message=sanitized
        )

    # 3. Obvious travel/app messages (regex fast-path - skip LLM call)
    if check_travel_or_app_topic(sanitized):
        return GuardrailResult(passed=True, sanitized_message=sanitized)

    # 4. LLM topic classifier (gpt-4o-mini - handles context, language, ambiguity)
    try:
        is_on_topic = await classify_topic_relevance(sanitized)
    except Exception:
        logger.warning("LLM topic classifier failed, failing open")
        is_on_topic = True  # Fail-open: let system prompt handle edge cases

    if not is_on_topic:
        return GuardrailResult(
            passed=False, failed_check="topic_boundary", sanitized_message=sanitized
        )

    return GuardrailResult(passed=True, sanitized_message=sanitized)


# ---------------------------------------------------------------------------
# Audit logging
# ---------------------------------------------------------------------------


def log_audit(
    event: AuditEvent,
    user_id: str,
    session_id: str | None = None,
    detail: dict | None = None,
) -> None:
    entry = {
        "_type": "scout_audit",
        "event": event,
        "userId": user_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    if session_id:
        entry["sessionId"] = session_id
    if detail:
        entry["detail"] = detail
    print(json.dumps(entry), file=sys.stdout, flush=True)
