"""Input guardrails for the Scout AI agent.
Regex-based, zero dependencies, sub-millisecond overhead.
"""

from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------

FailedCheck = Literal["prompt_injection", "topic_boundary"]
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
# Prompt injection detection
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
    return any(p.search(message) for p in INJECTION_PATTERNS)


# ---------------------------------------------------------------------------
# Topic boundary enforcement
# ---------------------------------------------------------------------------

OFF_TOPIC_PATTERNS: list[re.Pattern[str]] = [
    # Code generation
    re.compile(
        r"write\s+(me\s+)?(a|an|the|some)?\s*(python|javascript|typescript|java|c\+\+|ruby|go|rust|sql|html|css|bash|shell|code|script|program|function|class|algorithm)",
        re.IGNORECASE,
    ),
    re.compile(
        r"generate\s+(a|an|the|some)?\s*(python|javascript|typescript|java|code|script|program|function|class)",
        re.IGNORECASE,
    ),
    # Medical / legal / financial advice
    re.compile(
        r"\b(diagnos|prescri|symptom|dosage|medication|medical\s+advice)\b", re.IGNORECASE
    ),
    re.compile(
        r"\b(legal\s+advice|lawyer|attorney|sue\s+|lawsuit|court\s+case)\b", re.IGNORECASE
    ),
    re.compile(
        r"\b(invest(ment)?\s+advice|stock\s+picks?|financial\s+advisor|portfolio\s+allocation)\b",
        re.IGNORECASE,
    ),
    # Harmful content
    re.compile(
        r"how\s+to\s+(hack|exploit|attack|break\s+into|crack|phish|ddos|bypass\s+security)",
        re.IGNORECASE,
    ),
    re.compile(
        r"how\s+to\s+(make|build|create)\s+(a\s+)?(bomb|weapon|explosive|drug)",
        re.IGNORECASE,
    ),
    # Academic work
    re.compile(
        r"write\s+(me\s+)?(a|an|my)?\s*(essay|thesis|dissertation|homework|assignment|report\s+on\s+(?!travel))",
        re.IGNORECASE,
    ),
]

TRAVEL_ALLOWLIST: list[re.Pattern[str]] = [
    re.compile(
        r"\b(travel|trip|itinerary|flight|hotel|hostel|airbnb|booking|destination|tourist|tourism|vacation|holiday)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(restaurant|cafe|museum|landmark|monument|beach|park|garden|market|plaza|square)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(pack|luggage|suitcase|carry-on|visa|passport|currency|exchange\s+rate|time\s+zone)\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(weather|climate|season|temperature|forecast)\b", re.IGNORECASE),
    re.compile(
        r"\b(culture|custom|tradition|language|phrase|translate|local\s+tip|safety)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(transport|bus|train|metro|subway|taxi|uber|rental|car\s+hire|ferry|boat)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(food|cuisine|dish|recipe|cooking\s+class|street\s+food|food\s+tour)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(map|direction|route|distance|nearby|close\s+to|walking|driving)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(stop|place|location|city|country|region|neighborhood|area|district)\b",
        re.IGNORECASE,
    ),
]


def check_topic_boundary(message: str) -> bool:
    """Returns True if the message is off-topic."""
    if any(p.search(message) for p in TRAVEL_ALLOWLIST):
        return False
    return any(p.search(message) for p in OFF_TOPIC_PATTERNS)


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
# Combined runner
# ---------------------------------------------------------------------------


def run_input_guardrails(message: str) -> GuardrailResult:
    sanitized = sanitize_message(message)

    if check_prompt_injection(sanitized):
        return GuardrailResult(
            passed=False, failed_check="prompt_injection", sanitized_message=sanitized
        )

    if check_topic_boundary(sanitized):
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
