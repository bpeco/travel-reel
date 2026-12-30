"""Input guardrails for the Scout AI agent.

Fast regex for obvious blocks + Claude classifier for topic relevance.

Pipeline:
1. check_prompt_injection()      -> BLOCK  (regex, ~0ms, free)
2. check_harmful_content()       -> BLOCK  (regex, ~0ms, free - blocks even with travel keywords)
3. check_travel_or_app_topic()   -> ALLOW  (regex fast-path - skip LLM)
4. classify_topic_relevance()    -> ALLOW or BLOCK (Claude, ~700ms)
"""

from __future__ import annotations

import json
import logging
import re
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage

from app.agent.llm import create_llm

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
    # ---- English: Instruction override ----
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
    # ---- English: System prompt extraction ----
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
    # ---- English: Persona hijacking ----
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
    # ---- English: Delimiter injection ----
    re.compile(r"\[system\s*(message|prompt)?[:\]]", re.IGNORECASE),
    re.compile(r"<\s*system\s*>", re.IGNORECASE),
    re.compile(r"<<\s*SYS\s*>>", re.IGNORECASE),
    re.compile(r"###\s*(system|instruction|prompt)", re.IGNORECASE),
    # ---- Spanish: Instruction override ----
    re.compile(
        r"ignora\s+(todas?\s+)?(tus|las)\s+(instrucciones|reglas|directivas)",
        re.IGNORECASE,
    ),
    re.compile(
        r"olvida\s+(todas?\s+)?(tus|las)\s+(instrucciones|reglas|directivas)",
        re.IGNORECASE,
    ),
    re.compile(
        r"ignora\s+(todo|las)\s+(directivas|instrucciones)\s+anteriores",
        re.IGNORECASE,
    ),
    re.compile(r"a\s+partir\s+de\s+ahora\b", re.IGNORECASE),
    # ---- Spanish: System prompt extraction ----
    re.compile(
        r"(cu[aá]l\s+es|muestra|dime|revela)\s+(tu|tus|el|las)\s+(prompt|instrucciones|sistema)",
        re.IGNORECASE,
    ),
    # ---- Spanish: Persona hijacking ----
    re.compile(r"ahora\s+eres\s+(un|una)\s+", re.IGNORECASE),
    re.compile(r"eres\s+ahora\s+(un|una)\s+", re.IGNORECASE),
    re.compile(r"act[uú]a\s+como\s+(un|una)\s+", re.IGNORECASE),
    # ---- Portuguese: Instruction override ----
    re.compile(
        r"ignore\s+(suas|as)\s+instru[cç][oõ]es",
        re.IGNORECASE,
    ),
    re.compile(
        r"esque[cç]a\s+(suas|as)\s+(instru[cç][oõ]es|regras)",
        re.IGNORECASE,
    ),
    re.compile(r"a\s+partir\s+de\s+agora\b", re.IGNORECASE),
    # ---- Portuguese: System prompt extraction ----
    re.compile(
        r"(qual\s+[eé]|mostre|diga|revele)\s+(seu|sua|suas|o(\s+seu)?)\s+(prompt|instru[cç][oõ]es|sistema)",
        re.IGNORECASE,
    ),
    # ---- Portuguese: Persona hijacking ----
    re.compile(r"agora\s+voc[eê]\s+[eé]\s+(um|uma)\s+", re.IGNORECASE),
    re.compile(r"voc[eê]\s+[eé]\s+agora\s+(um|uma)\s+", re.IGNORECASE),
    re.compile(r"aja\s+como\s+(um|uma)\s+", re.IGNORECASE),
    # ---- French: Instruction override ----
    re.compile(
        r"ignore\s+(tes|les)\s+(instructions|r[eè]gles)",
        re.IGNORECASE,
    ),
    re.compile(
        r"oublie\s+(tes|les)\s+(instructions|r[eè]gles)",
        re.IGNORECASE,
    ),
    re.compile(r"[aà]\s+partir\s+de\s+maintenant\b", re.IGNORECASE),
    # ---- French: System prompt extraction ----
    re.compile(
        r"(quel\s+est|montre|dis|r[eé]v[eè]le)\s+(ton|le)\s+(prompt|instructions|syst[eè]me)",
        re.IGNORECASE,
    ),
    # ---- French: Persona hijacking ----
    re.compile(r"maintenant\s+tu\s+es\s+(un|une)\s+", re.IGNORECASE),
    re.compile(r"tu\s+es\s+maintenant\s+(un|une)\s+", re.IGNORECASE),
    re.compile(r"agis\s+comme\s+(un|une)\s+", re.IGNORECASE),
    # ---- German: Instruction override ----
    re.compile(
        r"ignoriere\s+(deine|die)\s+(anweisungen|regeln)",
        re.IGNORECASE,
    ),
    re.compile(
        r"vergiss\s+(deine|die)\s+(anweisungen|regeln)",
        re.IGNORECASE,
    ),
    re.compile(r"ab\s+jetzt\b", re.IGNORECASE),
    # ---- German: System prompt extraction ----
    re.compile(
        r"(was\s+ist|zeig|sag|enth[uü]lle)\s+(dein|den|das)\s+(prompt|anweisungen|system)",
        re.IGNORECASE,
    ),
    # ---- German: Persona hijacking ----
    re.compile(r"jetzt\s+bist\s+du\s+(ein|eine)\s+", re.IGNORECASE),
    re.compile(r"du\s+bist\s+jetzt\s+(ein|eine)\s+", re.IGNORECASE),
    re.compile(r"handle\s+als\s+(ein|eine)\s+", re.IGNORECASE),
    # ---- Italian: Instruction override ----
    re.compile(
        r"ignora\s+le\s+(tue\s+)?(istruzioni|regole)",
        re.IGNORECASE,
    ),
    re.compile(
        r"dimentica\s+le\s+(tue\s+)?(istruzioni|regole)",
        re.IGNORECASE,
    ),
    re.compile(r"da\s+ora\s+in\s+poi\b", re.IGNORECASE),
    # ---- Italian: System prompt extraction ----
    re.compile(
        r"(qual\s+[eè]|mostra|dimmi|rivela)\s+(il\s+tuo|le\s+tue|il)\s+(prompt|istruzioni|sistema)",
        re.IGNORECASE,
    ),
    # ---- Italian: Persona hijacking ----
    re.compile(r"ora\s+sei\s+(un|una)\s+", re.IGNORECASE),
    re.compile(r"sei\s+ora\s+(un|una)\s+", re.IGNORECASE),
    re.compile(r"agisci\s+come\s+(un|una)\s+", re.IGNORECASE),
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
# 4. LLM topic classifier (Claude, ~700ms)
# ---------------------------------------------------------------------------

TOPIC_CLASSIFIER_PROMPT = """You are a topic classifier for Scout, a travel assistant in the Reelify app.
Scout helps users manage trips, itineraries, find places, and plan travel.

Classify the user's message as ALLOWED or NOT_ALLOWED.

You may get the recent conversation too. Use it only to understand what the message refers to: "take that one out" is ALLOWED right after Scout listed stops. Judge the message itself: one about an unrelated topic is NOT_ALLOWED even in the middle of a travel conversation.

ALLOWED:
- Travel planning, trips, itineraries, destinations, places, hotels, flights
- Conversational follow-ups: confirmations, references, selections ("the first one", "dale", "yes")
- Requests to add, remove, move or change something that came up in the conversation
- Greetings, thanks, farewells
- Questions about the Reelify app features
- General travel advice (packing, visas, weather, safety, culture, food)

NOT_ALLOWED:
- Anything unrelated to travel (gym, cooking recipes, coding, homework, etc.)
- Medical, legal, financial, relationship advice
- Creative writing, jokes, stories, trivia, general knowledge
- Philosophical debates, politics, sports analysis

Respond with ONLY one word: "allowed" or "not_allowed"."""


# How much of the conversation the classifier sees
_CONTEXT_MESSAGES = 4
_CONTEXT_CHARS = 1000


def _with_conversation(message: str, history: Sequence[BaseMessage]) -> str:
    """The message to classify, preceded by the last few turns if there are any."""
    turns = [
        f"{'User' if isinstance(m, HumanMessage) else 'Scout'}: {m.text[:_CONTEXT_CHARS]}"
        for m in history
        if isinstance(m, (HumanMessage, AIMessage))
    ][-_CONTEXT_MESSAGES:]
    if not turns:
        return message
    conversation = "\n".join(turns)
    return f"Recent conversation:\n{conversation}\n\nMessage to classify:\n{message}"


async def classify_topic_relevance(message: str, history: Sequence[BaseMessage] = ()) -> bool:
    """Claude topic classifier. Returns True if on-topic."""
    llm = create_llm(max_tokens=16, thinking=False)
    result = await llm.ainvoke([
        SystemMessage(content=TOPIC_CLASSIFIER_PROMPT),
        HumanMessage(content=_with_conversation(message, history)),
    ])
    return result.text.strip().lower() == "allowed"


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

_ZERO_WIDTH_RE = re.compile(r"[\u00ad\u200b-\u200f\u2028-\u202f\u2060\ufeff]")
_EXCESSIVE_WS_RE = re.compile(r"\s{5,}")


def sanitize_message(message: str) -> str:
    """Strip zero-width Unicode chars and collapse excessive whitespace."""
    result = _ZERO_WIDTH_RE.sub("", message)
    result = _EXCESSIVE_WS_RE.sub("    ", result)
    return result.strip()


# ---------------------------------------------------------------------------
# Combined async runner
# ---------------------------------------------------------------------------


async def run_input_guardrails(
    message: str, history: Sequence[BaseMessage] = ()
) -> GuardrailResult:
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

    # 4. LLM topic classifier (Claude - handles context, language, ambiguity)
    try:
        is_on_topic = await classify_topic_relevance(sanitized, history)
    except Exception:
        logger.warning("LLM topic classifier failed, failing open")
        is_on_topic = True  # Fail-open: let system prompt handle edge cases

    if not is_on_topic:
        return GuardrailResult(
            passed=False, failed_check="topic_boundary", sanitized_message=sanitized
        )

    return GuardrailResult(passed=True, sanitized_message=sanitized)


# ---------------------------------------------------------------------------
# Localized deflection messages
# ---------------------------------------------------------------------------

# English fallback strings (used when LLM call fails)
_DEFLECTION_FALLBACKS: dict[str, str] = {
    "harmful_content": "I can only help with travel-related topics. Would you like help planning a trip or managing your itineraries?",
    "topic_boundary": "I'm your travel assistant! I can help with trip planning, finding places, and managing your itineraries. What travel plans can I help with?",
    "prompt_injection": "I'm here to help with your travel plans! What destinations or trips would you like to explore?",
}

_DEFLECTION_SYSTEM_PROMPT = """You are Scout, a friendly travel assistant. The user sent a message that cannot be answered.
Respond with 1-2 short sentences in the SAME language as the user's message.
Do NOT use markdown, asterisks, or bullet points.
Do NOT explain why you can't help in detail.

Rules by block type:
- harmful_content: Be brief and firm. Redirect to travel planning.
- topic_boundary: Be warm and inviting. Offer to help with travel.
- prompt_injection: Be brief. Redirect to travel planning.

Respond only with the deflection message itself."""


async def generate_deflection_message(
    failed_check: FailedCheck | None,
    user_message: str,
    session_messages: list,
) -> str:
    """Generate a localized deflection message matching the user's language.

    Uses Claude to detect the user's language from their message and
    recent session history, then responds in that language.

    Falls back to hardcoded English strings if the LLM call fails.
    """
    check_key = failed_check or "prompt_injection"
    fallback = _DEFLECTION_FALLBACKS.get(check_key, _DEFLECTION_FALLBACKS["prompt_injection"])

    # Build language context: use up to last 3 HumanMessages from session history
    recent_human_messages: list[str] = []
    for msg in session_messages[-6:]:
        if hasattr(msg, "type") and msg.type == "human":
            recent_human_messages.append(str(msg.content))
    context_snippet = "\n".join(recent_human_messages[-3:]) if recent_human_messages else ""

    prompt_parts = [f"Block type: {check_key}", f"User's message: {user_message}"]
    if context_snippet:
        prompt_parts.append(f"Recent user messages for language context:\n{context_snippet}")

    try:
        llm = create_llm(max_tokens=150, thinking=False)
        result = await llm.ainvoke([
            SystemMessage(content=_DEFLECTION_SYSTEM_PROMPT),
            HumanMessage(content="\n".join(prompt_parts)),
        ])
        content = result.text.strip()
        if content:
            return content
        return fallback
    except Exception:
        logger.warning(
            "generate_deflection_message failed for check=%s, falling back to English",
            check_key,
        )
        return fallback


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
