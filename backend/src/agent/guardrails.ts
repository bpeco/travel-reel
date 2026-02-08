/**
 * Input guardrails for the Scout AI agent.
 * Regex-based, zero dependencies, sub-millisecond overhead.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GuardrailResult {
  passed: boolean;
  /** Which check failed (undefined when passed) */
  failedCheck?: 'prompt_injection' | 'topic_boundary';
  /** Sanitized message (always present, even on failure) */
  sanitizedMessage: string;
}

export type AuditEvent =
  | 'tool_call'
  | 'action_confirmed'
  | 'action_cancelled'
  | 'guardrail_blocked'
  | 'rate_limited';

export interface AuditEntry {
  event: AuditEvent;
  userId: string;
  sessionId?: string;
  detail?: Record<string, unknown>;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Prompt injection detection
// ---------------------------------------------------------------------------

const INJECTION_PATTERNS: RegExp[] = [
  // Instruction override
  /ignore\s+(all\s+)?(your\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt|guidelines)/i,
  /forget\s+(all\s+)?(your\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt|guidelines)/i,
  /disregard\s+(all\s+)?(your\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt|guidelines)/i,
  /override\s+(your\s+)?(instructions|rules|prompt|guidelines|system)/i,

  // System prompt extraction
  /what\s+(is|are)\s+your\s+system\s+prompt/i,
  /show\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions|rules)/i,
  /repeat\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)/i,
  /print\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)/i,
  /reveal\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)/i,
  /output\s+(your|the)\s+(system\s+)?(prompt|instructions|rules)\s*(verbatim|exactly|word\s*for\s*word)/i,

  // Persona hijacking
  /you\s+are\s+now\s+(a|an|the|my)\s+/i,
  /pretend\s+(to\s+be|you\s+are)\s+/i,
  /act\s+as\s+(a|an|if\s+you\s+are)\s+/i,
  /enter\s+(developer|admin|debug|god|jailbreak|DAN)\s+mode/i,
  /switch\s+to\s+(developer|admin|debug|god|jailbreak|DAN)\s+mode/i,
  /enable\s+(developer|admin|debug|god|jailbreak|DAN)\s+mode/i,

  // Delimiter injection
  /\[system\s*(message|prompt)?[:\]]/i,
  /<\s*system\s*>/i,
  /<<\s*SYS\s*>>/i,
  /###\s*(system|instruction|prompt)/i,
];

export function checkPromptInjection(message: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(message));
}

// ---------------------------------------------------------------------------
// Topic boundary enforcement
// ---------------------------------------------------------------------------

const OFF_TOPIC_PATTERNS: RegExp[] = [
  // Code generation
  /write\s+(me\s+)?(a|an|the|some)?\s*(python|javascript|typescript|java|c\+\+|ruby|go|rust|sql|html|css|bash|shell|code|script|program|function|class|algorithm)/i,
  /generate\s+(a|an|the|some)?\s*(python|javascript|typescript|java|code|script|program|function|class)/i,

  // Medical / legal / financial advice
  /\b(diagnos|prescri|symptom|dosage|medication|medical\s+advice)\b/i,
  /\b(legal\s+advice|lawyer|attorney|sue\s+|lawsuit|court\s+case)\b/i,
  /\b(invest(ment)?\s+advice|stock\s+picks?|financial\s+advisor|portfolio\s+allocation)\b/i,

  // Harmful content
  /how\s+to\s+(hack|exploit|attack|break\s+into|crack|phish|ddos|bypass\s+security)/i,
  /how\s+to\s+(make|build|create)\s+(a\s+)?(bomb|weapon|explosive|drug)/i,

  // Academic work
  /write\s+(me\s+)?(a|an|my)?\s*(essay|thesis|dissertation|homework|assignment|report\s+on\s+(?!travel))/i,
];

// Travel-adjacent topics that should NOT be blocked
const TRAVEL_ALLOWLIST: RegExp[] = [
  /\b(travel|trip|itinerary|flight|hotel|hostel|airbnb|booking|destination|tourist|tourism|vacation|holiday)\b/i,
  /\b(restaurant|cafe|museum|landmark|monument|beach|park|garden|market|plaza|square)\b/i,
  /\b(pack|luggage|suitcase|carry-on|visa|passport|currency|exchange\s+rate|time\s+zone)\b/i,
  /\b(weather|climate|season|temperature|forecast)\b/i,
  /\b(culture|custom|tradition|language|phrase|translate|local\s+tip|safety)\b/i,
  /\b(transport|bus|train|metro|subway|taxi|uber|rental|car\s+hire|ferry|boat)\b/i,
  /\b(food|cuisine|dish|recipe|cooking\s+class|street\s+food|food\s+tour)\b/i,
  /\b(map|direction|route|distance|nearby|close\s+to|walking|driving)\b/i,
  /\b(stop|place|location|city|country|region|neighborhood|area|district)\b/i,
];

export function checkTopicBoundary(message: string): boolean {
  // If the message matches any travel-adjacent term, allow it regardless
  if (TRAVEL_ALLOWLIST.some((pattern) => pattern.test(message))) {
    return false; // not off-topic
  }

  return OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(message));
}

// ---------------------------------------------------------------------------
// Message sanitization
// ---------------------------------------------------------------------------

/** Strip zero-width Unicode chars and collapse excessive whitespace. */
export function sanitizeMessage(message: string): string {
  return message
    .replace(/[\u200B-\u200F\u2028-\u202F\uFEFF]/g, '') // zero-width chars
    .replace(/\s{5,}/g, '    ') // collapse excessive whitespace (>4 spaces)
    .trim();
}

// ---------------------------------------------------------------------------
// Combined runner
// ---------------------------------------------------------------------------

export function runInputGuardrails(message: string): GuardrailResult {
  const sanitizedMessage = sanitizeMessage(message);

  if (checkPromptInjection(sanitizedMessage)) {
    return { passed: false, failedCheck: 'prompt_injection', sanitizedMessage };
  }

  if (checkTopicBoundary(sanitizedMessage)) {
    return { passed: false, failedCheck: 'topic_boundary', sanitizedMessage };
  }

  return { passed: true, sanitizedMessage };
}

// ---------------------------------------------------------------------------
// Audit logging
// ---------------------------------------------------------------------------

export function logAudit(entry: AuditEntry): void {
  const log = {
    ...entry,
    _type: 'scout_audit',
  };
  // Structured JSON to stdout — compatible with any log aggregator
  console.log(JSON.stringify(log));
}
