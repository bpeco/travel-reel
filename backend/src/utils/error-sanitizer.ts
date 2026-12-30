/**
 * Error sanitization utility.
 *
 * Prevents internal implementation details (stack traces, database errors,
 * file paths, service names) from leaking to API clients.
 */

/** Patterns that indicate an internal/technical error message */
const INTERNAL_ERROR_PATTERNS = [
  /supabase/i,
  /postgres/i,
  /pg_/i,
  /constraint/i,
  /violates/i,
  /relation ".*"/i,
  /column ".*"/i,
  /ECONNREFUSED/i,
  /ENOTFOUND/i,
  /ETIMEDOUT/i,
  /socket hang up/i,
  /fetch failed/i,
  /network error/i,
  /openai/i,
  /anthropic/i,
  /claude/i,
  /whisper/i,
  /google.*api/i,
  /api[_\s-]?key/i,
  /token.*invalid/i,
  /jwt/i,
  /service[_\s-]?role/i,
  /\.service\./i,
  /at\s+\S+\s+\(.*:\d+:\d+\)/,  // stack trace lines
  /\/[a-z]+\/[a-z]+\//i,         // file paths like /usr/src/app/...
  /node_modules/i,
  /Failed to/i,                   // service-layer error prefixes
];

/** Known safe error messages that can be forwarded to clients as-is */
const SAFE_ERROR_MESSAGES = [
  'not found',
  'access denied',
  'No confirmed locations',
  'No confirmed',
  'Trip not found or access denied',
  'Reel not found',
  'Access denied',
];

const DEFAULT_MESSAGE = 'An unexpected error occurred. Please try again.';

/**
 * Sanitize an error message for client-facing API responses.
 *
 * - Known safe messages (not found, access denied, etc.) pass through.
 * - Messages matching internal patterns are replaced with a generic message.
 * - Short, non-technical messages pass through.
 */
export function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);

  // Allow known safe messages through
  for (const safe of SAFE_ERROR_MESSAGES) {
    if (raw.includes(safe)) {
      return raw;
    }
  }

  // Block messages matching internal patterns
  for (const pattern of INTERNAL_ERROR_PATTERNS) {
    if (pattern.test(raw)) {
      return DEFAULT_MESSAGE;
    }
  }

  // If the message is reasonably short and non-technical, allow it
  if (raw.length <= 200) {
    return raw;
  }

  return DEFAULT_MESSAGE;
}

/**
 * Classify an error into an HTTP-friendly status code based on its message.
 * Returns null if no specific classification applies (caller should use 500).
 */
export function classifyError(error: unknown): { status: number; message: string } | null {
  const raw = error instanceof Error ? error.message : String(error);

  if (raw.includes('not found') || raw.includes('Not found')) {
    return { status: 404, message: sanitizeErrorMessage(error) };
  }
  if (raw.includes('Access denied') || raw.includes('access denied')) {
    return { status: 403, message: sanitizeErrorMessage(error) };
  }
  if (raw.includes('No confirmed locations') || raw.includes('No confirmed')) {
    return { status: 422, message: sanitizeErrorMessage(error) };
  }

  return null;
}
