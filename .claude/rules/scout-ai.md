# Scout AI Agent (backend-python)

## Architecture

- **Runtime:** Python / FastAPI (separate service from Node.js backend)
- **Framework:** LangGraph StateGraph (start -> agent -> tools -> agent loop -> end)
- **Model:** claude-haiku-5-5 for everything (`SCOUT_MODEL` in `app/config.py`, client in `app/agent/llm.py`)
  - Agent: tool binding, adaptive thinking, max_tokens 8000 (thinking counts toward it)
  - Summarization (max_tokens 300) and guardrails (16 and 150): thinking off
- **Claude message rules:** system messages only at the start (app notes go as `HumanMessage`), the conversation can't end with an assistant message, no `temperature`, and replies are read with `message.text`
- **State:** messages, userId, activeTripId, activeTripName, isDraftMode

## Communication Pattern

Node.js backend proxies `/chat` requests to Python service:
- Passes `Authorization` header for JWT validation
- Adds `X-User-Id` and `X-Internal-Secret` internal headers
- Python service trusts `X-User-Id` only when `X-Internal-Secret` matches `INTERNAL_API_SECRET`

## Tools (9)

| Tool | Purpose | Mutating? |
|------|---------|-----------|
| `get_user_trips` | List user's trips | No |
| `get_trip_details` | Get trip + itineraries summary | No |
| `get_itinerary_details` | Get itinerary + stops with locations | No |
| `get_trip_places` | Get saved places for a trip | No |
| `search_nearby_places` | Google Places search for POIs | No |
| `add_stop_to_itinerary` | Propose stop addition | Yes (requires confirmation) |
| `remove_stop_from_itinerary` | Propose stop removal | Yes (requires confirmation) |
| `move_stop_between_days` | Propose moving stop to different day | Yes (requires confirmation) |
| `create_itinerary` | Create itinerary from reel | Yes (requires confirmation) |

## Sessions

- In-memory Map with **30-minute TTL**
- **15-message window** with automatic summarization via Claude
- Cleanup every 5 minutes
- Sessions keyed by sessionId (UUID generated on first message)

## Guardrails (4-step hybrid pipeline)

1. **Prompt injection detection** (regex, ~0ms): instruction overrides, persona hijacking, delimiter injection
2. **Harmful content blocking** (regex, ~0ms): code generation, medical/legal/financial advice — checked BEFORE travel keywords
3. **Travel topic fast-path** (regex, ~0ms): if obviously travel-related, skip LLM
4. **Topic classification** (Claude): only called when regex fast-path doesn't match; sees the last 4 messages so follow-ups like "take that one out" pass; fails open

Also includes `generate_deflection_message()` (Claude) for localized rejection messages in user's language.
Input sanitization: zero-width chars, whitespace normalization.

## Rate Limiting (per-user, sliding window)

| Limiter | Limit |
|---------|-------|
| `chatRateLimiter` | 20 messages/min |
| `searchPlacesRateLimiter` | 10 searches/min |
| `mutationRateLimiter` | 15 add/remove ops/min |

## Batch Confirmation Flow

1. Agent calls mutating tools (add_stop, remove_stop, move_stop, create_itinerary) — may produce multiple in one turn
2. Tools return `pendingActions: PendingAction[]` (batch array, not singular)
3. Response sent to client with `pendingActions` field
4. Client shows single ActionCard with numbered list + "Confirm All / Cancel All"
5. User confirms/cancels -> client sends `confirmActions: { confirmed: bool, actions: PendingAction[] }`
6. On confirm: all actions executed with partial failure handling + summary response; on cancel: all dismissed

Action types: `add_stop`, `remove_stop`, `create_itinerary`, `move_stop`

## System Prompt

The Scout AI is a travel assistant that:
- Helps manage trips, itineraries, and saved places
- Can search for nearby points of interest
- Suggests additions/removals to itineraries (with user confirmation)
- Can create new itineraries from processed reels
- Stays within travel-related topics
- Responds in the user's language
