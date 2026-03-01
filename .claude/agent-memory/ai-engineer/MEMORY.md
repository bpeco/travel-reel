# AI Engineer Memory - TravelReel

## OpenAI Model Updates

### gpt-4.1-mini Migration (2026-02-10)
- Successfully migrated from `gpt-4o-mini` to `gpt-4.1-mini` in location extraction service
- Updated both occurrences: `extractLocations()` and `extractDestinations()` functions
- Model change required in lines 232 and 291 of `location-extraction.service.ts`
- No breaking changes to function calling schema — fully backward compatible

## Location Extraction Enhancements

### Recommended Starting Point Feature
- Added `recommended_start` field to single-day extraction tool schema
- Added `recommended_starts_by_day` array to multi-day extraction tool schema
- Multi-day schema includes array of `{day_number, location_name}` objects for per-day recommendations
- LLM instructed to identify the most iconic/popular/must-see attraction as starting point
- Field must match exactly one of the extracted location names for easy downstream lookup

### Implementation Pattern
```typescript
// Single-day tool schema addition:
recommended_start: {
  type: 'string',
  description: 'The name of the location that should be the recommended starting point...'
}

// Multi-day tool schema addition:
recommended_starts_by_day: {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      day_number: { type: 'integer' },
      location_name: { type: 'string' }
    }
  }
}
```

### Type Flow
- `ExtractionResult` interface (service) → `recommendedStartLocationName?: string`
- `JobResult` interface (job.types.ts and api.types.ts) → `recommendedStartLocationName?: string`
- Frontend `JobResult` interface (travel-reel/types/api.types.ts) → same field
- Passed through `buildJobResult()` function in process-reel route

## Prompt Design Notes

### System Prompt Updates
- Added "Recommended starting point" section to both single-day and multi-day system prompts
- Instruction: identify most iconic/popular/must-see attraction
- Return exact name as it appears in locations array
- Nullable if no locations or unclear
- Multi-day variant: per-day recommendations for each day's locations

## Validation Logic (2026-02-10)

### Post-Parse Validation for recommended_start
Added validation in `location-extraction.service.ts` after LLM returns function call response:

1. **Single-day**: Validates `args.recommended_start` matches one of `args.locations[].name`
   - If match → use it
   - If no match → apply fallback:
     - Try: first location with priority category (landmark, museum, monument, beach, park)
     - Else: first location in array
     - Else: undefined
   - Logs warning when fallback is triggered

2. **Multi-day**: Validates each day's `recommended_starts_by_day[].location_name` against locations for that day
   - Logs warning for each day with invalid match
   - Uses first day's recommendation as overall `recommendedStartLocationName` (if valid)
   - Current return structure only supports single recommended start (not per-day array)

### Rationale
- LLM occasionally returns hallucinated or paraphrased location names
- Validation ensures downstream code can rely on exact name match for lookup
- Fallback prioritizes tourist-focused categories to maintain user intent
- Warnings enable monitoring of LLM accuracy without breaking functionality

## Scout AI Session Management (2026-02-17)

### Session Window Expansion
- **MAX_MESSAGES increased from 15 to 25** in `backend-python/app/agent/session.py`
- Allows ~12-13 exchanges before summarization (vs 7-8 previously)
- Reduces summarization frequency for better context retention

### Summarization Improvements
- **max_tokens increased from 200 to 300** for summarization LLM calls
- **Enhanced summarization prompt** to preserve critical identifiers:
  - Explicitly asks to preserve UUIDs (trip IDs, itinerary IDs, stop IDs)
  - Preserves trip names, location names, itinerary names
  - Preserves actions taken (add/remove operations)
  - Example format: `User asked about trip "Paris Adventure" (ID: a1b2c3d4-...). Added stops: Eiffel Tower (stop ID: e5f6g7h8-...), Louvre Museum.`
- **Rationale**: Previous summaries lost critical IDs, causing Scout AI to lose track of which trip/itinerary was being discussed

### Rate Limiting Refinement
- **confirmAction requests bypass chat rate limit** (`backend-python/app/routes/chat.py`)
- Chat rate limiter (20 msgs/min) only applies to new user messages, not confirmations
- Mutations already have their own rate limiter (15 ops/min) enforced in individual tools
- **ChatRequest schema update**: `message` field now optional when `confirm_action` is present
- Validation ensures either `message` or `confirmAction` is provided (422 error if both null)
- **Rationale**: User shouldn't be penalized for confirming pending actions — only for generating new LLM responses

### Test Coverage
- Added `test_summarization_triggers_at_25_messages` — verifies summarization triggers when exceeding 25 messages
- Added `test_summarization_preserves_ids` — verifies prompt includes instructions to preserve UUIDs and names
- Added `test_confirm_action_bypasses_rate_limit` — verifies confirmAction bypasses chat rate limit when exhausted
- All 103 tests pass (including guardrail deflection message tests)

## Scout AI Localized Deflection Messages (2026-03-01)

### Feature
- Guardrail deflection responses now match the user's language instead of always returning hardcoded English
- Spanish user gets Spanish deflection, French user gets French deflection, etc.

### Implementation
- Added `generate_deflection_message(failed_check, user_message, session_messages)` async function to `backend-python/app/agent/guardrails.py`
- Uses `gpt-4o-mini` with `temperature=0.5`, `max_tokens=60`
- Language detected from `user_message` (primary) and up to last 3 HumanMessages from session history
- System prompt instructs: same language as user, warm/brief (1-2 sentences), no markdown, redirect to travel
- Block-type-aware tone: harmful_content → firm+brief; topic_boundary → warmer/inviting; prompt_injection → brief+redirect
- `chat.py` now calls `generate_deflection_message()` instead of inline hardcoded strings
- English fallbacks stored in `_DEFLECTION_FALLBACKS` dict — used when LLM call fails or returns empty string
- Empty LLM response also triggers fallback (guard against whitespace-only responses)

### Key Design Decision: Session Messages for Language Context
- Pass last 6 messages from session, filter to HumanMessages only, use last 3
- Avoids sending AIMessage content (English) as false language signal
- Type check: `hasattr(msg, "type") and msg.type == "human"` — works for LangChain BaseMessage subtypes

### Test Coverage Added (TestGenerateDeflectionMessage, 7 tests)
- `test_returns_llm_response_when_successful` — LLM response returned, correct model/params used
- `test_falls_back_to_english_on_llm_failure` — exception → fallback
- `test_falls_back_for_harmful_content_check` — per-check fallback correctness
- `test_falls_back_for_prompt_injection_check` — per-check fallback correctness
- `test_falls_back_for_none_check` — None failed_check → prompt_injection fallback
- `test_falls_back_on_empty_llm_response` — empty string → fallback
- `test_includes_session_messages_as_language_context` — HumanMessages appear in LLM prompt

## Testing Recommendations
- Verify LLM returns valid location names from the extracted list
- Test with 0 locations (should return null)
- Test with multi-day reels (should return array with per-day recommendations)
- Test edge cases: single location (should return that location), all equally popular (LLM chooses one)
- Test validation fallback: intentionally provide mismatched recommended_start to verify fallback logic
- Measure token cost impact (minimal — single string field)
- Test Scout AI conversations lasting 20+ messages to verify summarization preserves IDs
- Test rate limit bypass: exhaust chat rate limit, confirm action should succeed

## File Locations
- Prompts: `/Users/Bauti/Development/TravelReel/backend/src/prompts/location-extraction.ts`
- Service: `/Users/Bauti/Development/TravelReel/backend/src/services/location-extraction.service.ts`
- Backend types: `/Users/Bauti/Development/TravelReel/backend/src/types/job.types.ts`, `api.types.ts`
- Frontend types: `/Users/Bauti/Development/TravelReel/travel-reel/types/api.types.ts`
- Route: `/Users/Bauti/Development/TravelReel/backend/src/routes/process-reel.ts`
- Scout AI session: `/Users/Bauti/Development/TravelReel/backend-python/app/agent/session.py`
- Scout AI chat route: `/Users/Bauti/Development/TravelReel/backend-python/app/routes/chat.py`
- Scout AI types: `/Users/Bauti/Development/TravelReel/backend-python/app/types/chat.py`
- Scout AI tests: `/Users/Bauti/Development/TravelReel/backend-python/tests/unit/test_session.py`, `/Users/Bauti/Development/TravelReel/backend-python/tests/integration/test_chat.py`
