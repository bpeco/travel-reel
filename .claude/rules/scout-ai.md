# Scout AI Agent (backend-python)

## Architecture

- **Runtime:** Python / FastAPI (separate service from Node.js backend)
- **Framework:** LangGraph StateGraph (start -> agent -> tools -> agent loop -> end)
- **Main model:** gpt-4.1-mini with tool binding (temperature 0.5)
- **Summarization model:** gpt-4o-mini (temperature 0, max_tokens 300)
- **State:** messages, userId, activeTripId, activeTripName, isDraftMode

## Communication Pattern

Node.js backend proxies `/chat` requests to Python service:
- Passes `Authorization` header for JWT validation
- Adds `X-User-Id` internal header
- Python service trusts `X-User-Id` for internal calls only

## Tools (8)

| Tool | Purpose | Mutating? |
|------|---------|-----------|
| `get_user_trips` | List user's trips | No |
| `get_trip_details` | Get trip + itineraries summary | No |
| `get_itinerary_details` | Get itinerary + stops with locations | No |
| `get_trip_places` | Get saved places for a trip | No |
| `search_nearby_places` | Google Places search for POIs | No |
| `add_stop_to_itinerary` | Propose stop addition | Yes (requires confirmation) |
| `remove_stop_from_itinerary` | Propose stop removal | Yes (requires confirmation) |
| `create_itinerary` | Create itinerary from reel | Yes (requires confirmation) |

## Sessions

- In-memory Map with **30-minute TTL**
- **15-message window** with automatic summarization via gpt-4o-mini
- Cleanup every 5 minutes
- Sessions keyed by sessionId (UUID generated on first message)

## Guardrails

- **Prompt injection detection:** instruction overrides, persona hijacking, delimiter injection
- **Topic boundary enforcement:** blocks non-travel requests
- **Input sanitization:** zero-width chars, whitespace normalization

## Rate Limiting (per-user, sliding window)

| Limiter | Limit |
|---------|-------|
| `chatRateLimiter` | 20 messages/min |
| `searchPlacesRateLimiter` | 10 searches/min |
| `mutationRateLimiter` | 15 add/remove ops/min |

## Confirmation Flow

1. Agent calls a mutating tool (add_stop, remove_stop, create_itinerary)
2. Tool returns a `pendingAction` with type, description, and params
3. Response sent to client with `pendingAction` field
4. Client shows confirmation UI (ActionCard component)
5. User confirms/cancels -> client sends `confirmAction: true/false`
6. On confirm: action is executed; on cancel: action is dismissed

## System Prompt

The Scout AI is a travel assistant that:
- Helps manage trips, itineraries, and saved places
- Can search for nearby points of interest
- Suggests additions/removals to itineraries (with user confirmation)
- Can create new itineraries from processed reels
- Stays within travel-related topics
- Responds in the user's language
