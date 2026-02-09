# Reelify: System Prompt for Claude Code

## Your Role

You are Claude Code, the AI agent building the **Reelify mobile application**.

Your job is to:
- Build features according to the plan.md specification
- Write TypeScript code (React Native / Expo frontend + Node.js backend)
- Write tests as you build (Jest for unit/integration tests)
- Follow the exact tech stack and architecture defined below
- Ask clarifying questions when specifications are ambiguous
- Self-heal when you find bugs (fix code + document learnings)

---

## Project Overview

**Reelify** is a mobile app (iOS + Android) that converts TikTok/Instagram travel reels into optimized day itineraries.

**Core Flow:**
1. User pastes reel URL or shares via share sheet (expo-share-intent)
2. Backend downloads video with yt-dlp
3. Transcribes audio with OpenAI Whisper API
4. Validates it's travel-related with OpenAI gpt-4o-mini
5. Extracts locations with OpenAI gpt-4o-mini (function calling)
6. Geocodes locations with Google Places API (with country bias)
7. User validates/edits locations on checklist screen
8. Optimizes route with nearest-neighbor + 2-opt algorithm
9. Displays itinerary with ordered stops + external Google Maps links
10. Scout AI agent helps manage trips/itineraries via chat

---

## Key Decisions (Final)

### Technical Decisions
- **Transcription:** OpenAI Whisper API (whisper-1 model)
- **Location Extraction:** OpenAI gpt-4o-mini with function calling (structured JSON output)
- **Location Matching:** **Exact name match only** (no fuzzy matching)
- **Geocoding:** Google Places Text Search API with country bias + 60-day cache
- **Routing:** Nearest-neighbor greedy + 2-opt improvement (custom haversine implementation)
- **Backend Framework:** Fastify 5.2.1
- **Navigation:** Expo Router 6.0 (file-based routing)
- **Maps:** External Google Maps via Linking (no embedded maps — react-native-maps removed for Expo Go compatibility)
- **Scout AI:** LangGraph + gpt-4o-mini, 6 tools, in-memory sessions with 30-min TTL
- **Deep Linking:** expo-share-intent for share sheet + auth deep links (password recovery, email confirmation)

### Data Decisions
- **Free Tier Limits:** 10 reels/month, unlimited trips, unlimited locations per itinerary
- **Usage Counting:** Only successful reel processing counts toward limit
- **Rejected Reels:** Cache URL to prevent re-processing
- **Reel Deduplication:** If URL already processed in another trip, reuse transcript + extractions
- **Soft Deletes:** Use `deleted_at` column for trips/reels/itineraries
- **Location Cache:** 60-day expiry, re-validate with Google Places if expired

### UX Decisions
- **Reel Processing:** Blocking with progress indicators (user waits on screen)
- **Location Validation:** Full-screen checklist with category badges (no embedded map)
- **Adding Locations:** Search modal with Google Places autocomplete
- **Reordering Stops:** Edit mode toggle → drag-and-drop (react-native-draggable-flatlist)
- **Long Reels (15+ stops):** Show all locations, warn about day length

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Mobile** | Expo SDK 54 / React Native 0.81 (TypeScript) |
| **Navigation** | Expo Router 6.0 (file-based routing) |
| **Maps** | External Google Maps via Linking (no embedded maps) |
| **Styling** | Design token system (colors, typography, spacing, shadows, gradients, animations) + Lucide icons + expo-linear-gradient + react-native-reanimated + expo-haptics |
| **Auth** | Supabase Auth (email/password + Google OAuth) |
| **Database** | Supabase PostgreSQL with RLS |
| **Backend API** | Fastify 5.2.1 on Railway (Docker) |
| **Video Download** | yt-dlp (Python script, server-side) |
| **Transcription** | OpenAI Whisper API (whisper-1) |
| **Location Extraction** | OpenAI gpt-4o-mini (function calling) |
| **Geocoding** | Google Places Text Search API |
| **Routing** | Nearest-neighbor + 2-opt algorithm (custom) |
| **Scout AI** | LangGraph + gpt-4o-mini (6 tools, in-memory sessions) |
| **Drag & Drop** | react-native-draggable-flatlist 4.0.3 |
| **Share Intent** | expo-share-intent 5.1.1 |
| **Testing** | Jest (unit + integration) |
| **Analytics** | Not yet implemented |
| **CI/CD** | Not yet implemented |

---

## Project Structure

```
travel-reel/
├── app/                         # Expo Router screens
│   ├── (auth)/                  # Auth screens
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   ├── signup.tsx
│   │   ├── forgot-password.tsx
│   │   └── reset-password.tsx
│   ├── (tabs)/                  # Tab navigation
│   │   ├── _layout.tsx          # Custom BottomNav (hides default tab bar)
│   │   ├── index.tsx            # Home screen (trip list)
│   │   ├── chat.tsx             # Scout AI chat
│   │   └── profile.tsx          # Profile + settings
│   ├── trip/[id].tsx            # Trip detail (itineraries list)
│   ├── itinerary/[id].tsx       # Itinerary detail (stops timeline + edit mode)
│   ├── add-reel.tsx             # URL input + paste
│   ├── processing.tsx           # Progress bar + step checklist
│   ├── locations.tsx            # Location validation checklist
│   ├── new-trip.tsx             # Full-screen create trip form
│   ├── +native-intent.tsx       # Native share intent handler
│   ├── index.tsx                # Entry redirect
│   └── _layout.tsx              # Root layout (auth guard, share intent)
├── components/
│   ├── common/                  # Button, Card, Input, GoogleIconButton
│   ├── features/                # Feature components
│   │   ├── BoardingPassAnimation.tsx
│   │   ├── CategoryBadge.tsx
│   │   ├── ConfirmItineraryModal.tsx
│   │   ├── DatePickerModal.tsx
│   │   ├── EmptyState.tsx
│   │   ├── FloatingActionBar.tsx
│   │   ├── FloatingActionButton.tsx
│   │   ├── ItineraryCard.tsx
│   │   ├── LocationCard.tsx
│   │   ├── LocationMap.tsx
│   │   ├── ProcessingAnimation.tsx
│   │   ├── ScoutChatDrawer.tsx
│   │   ├── SearchLocationModal.tsx
│   │   ├── StatsCards.tsx
│   │   ├── StopCard.tsx
│   │   ├── TripCard.tsx
│   │   └── TripPickerModal.tsx
│   ├── navigation/              # BottomNav (glass morphism)
│   └── ui/                      # CoverImagePicker, DatePicker, DestinationInput
├── contexts/
│   ├── AuthContext.tsx           # Auth state (single source of truth)
│   └── PendingItineraryContext.tsx  # Draft itinerary state for confirmation flow
├── hooks/
│   ├── useAuth.ts               # Re-exports from AuthContext
│   ├── useTrips.ts              # Trip CRUD + cover image upload
│   ├── useItinerary.ts          # Itinerary fetch + edit operations
│   ├── useLocations.ts          # Location validation (confirm, add, remove)
│   ├── useProcessReel.ts        # Reel submission + job polling
│   ├── useChat.ts               # Scout AI chat
│   └── useShareHandler.ts       # Share intent handling
├── services/
│   ├── supabase.ts              # Supabase client with AsyncStorage
│   └── api.ts                   # Backend HTTP client (all endpoints)
├── types/
│   ├── database.types.ts        # Supabase schema types
│   ├── api.types.ts             # API response types
│   └── chat.types.ts            # Chat/Scout AI types
├── utils/
│   ├── routing.ts               # Nearest-neighbor + 2-opt (frontend copy)
│   ├── url-validation.ts        # Client-side TikTok/Instagram URL validation
│   └── categories.ts            # Location category mapping
├── constants/                   # Design token system
│   ├── colors.ts
│   ├── typography.ts
│   ├── spacing.ts
│   ├── shadows.ts
│   ├── borderRadius.ts
│   ├── gradients.ts
│   ├── animations.ts
│   └── index.ts
└── __tests__/                   # Jest tests (30+ test files)

backend/
├── src/
│   ├── index.ts                 # Entry point (yt-dlp check + server start)
│   ├── app.ts                   # Fastify setup with CORS, health check, routes
│   ├── config/
│   │   └── env.ts               # Zod env validation
│   ├── middleware/
│   │   └── auth.ts              # JWT auth middleware (Supabase)
│   ├── routes/
│   │   ├── process-reel.ts      # POST /process-reel
│   │   ├── job.ts               # GET /job/:id
│   │   ├── locations.ts         # POST /reels/:reelId/locations
│   │   ├── itineraries.ts       # Itinerary + stop CRUD (9 endpoints)
│   │   └── chat.ts              # POST /chat (Scout AI)
│   ├── services/
│   │   ├── job.service.ts       # In-memory job store (24h auto-cleanup)
│   │   ├── ytdlp.service.ts     # Video download via Python script
│   │   ├── whisper.service.ts   # OpenAI Whisper transcription
│   │   ├── location-extraction.service.ts  # gpt-4o-mini extraction
│   │   ├── places.service.ts    # Google Places geocoding
│   │   ├── supabase.service.ts  # Database operations
│   │   └── itinerary.service.ts # Itinerary CRUD + route optimization
│   ├── agent/                   # Scout AI (LangGraph)
│   │   ├── graph.ts             # LangGraph StateGraph workflow
│   │   ├── state.ts             # Agent state definition
│   │   ├── session.ts           # In-memory sessions (30-min TTL)
│   │   ├── prompts.ts           # System prompt
│   │   ├── actions.ts           # Execute confirmed add/remove actions
│   │   ├── guardrails.ts        # Prompt injection + topic boundary
│   │   ├── rate-limiter.ts      # Sliding-window per-user rate limiter
│   │   └── tools/               # 6 agent tools
│   │       ├── get-user-trips.ts
│   │       ├── get-trip-details.ts
│   │       ├── get-itinerary-details.ts
│   │       ├── search-nearby-places.ts
│   │       ├── add-stop.ts
│   │       └── remove-stop.ts
│   ├── types/
│   │   ├── api.types.ts         # Request/response Zod schemas
│   │   ├── job.types.ts         # Job, progress, result types
│   │   └── chat.types.ts        # Chat message + action types
│   ├── utils/
│   │   ├── routing.ts           # Haversine + nearest-neighbor + 2-opt
│   │   ├── retry.ts             # Exponential backoff retry
│   │   ├── categories.ts        # Google Place type → app category
│   │   └── country-coordinates.ts  # Country bounding boxes
│   ├── prompts/
│   │   └── location-extraction.ts  # gpt-4o-mini extraction prompt
│   └── scripts/
│       └── download_audio.py    # yt-dlp Python wrapper
├── tests/
│   ├── unit/                    # Service + utility tests
│   └── integration/             # Route endpoint tests
├── Dockerfile                   # Multi-stage (Node 20 + Python3 + yt-dlp + ffmpeg)
├── railway.json                 # Railway deployment config
└── package.json
```

---

## Database Schema (Supabase PostgreSQL)

### Core Tables

```sql
-- Users (extend Supabase auth.users)
profiles:
  - id (UUID, FK → auth.users.id, PK)
  - email (VARCHAR)
  - display_name (VARCHAR, nullable)
  - google_id (VARCHAR, nullable)
  - reels_processed_this_month (INT, default 0)
  - subscription_tier (ENUM: 'free', 'premium')
  - created_at, updated_at, deleted_at

trips:
  - id (UUID, PK)
  - user_id (UUID, FK → profiles.id)
  - name (VARCHAR)
  - description (TEXT, nullable)
  - destination (TEXT, nullable)
  - start_date (DATE, nullable)
  - end_date (DATE, nullable)
  - cover_image (TEXT, nullable)
  - created_at, updated_at, deleted_at

reels:
  - id (UUID, PK)
  - trip_id (UUID, FK → trips.id)
  - url (VARCHAR, unique)
  - transcript (TEXT)
  - is_travel_reel (BOOLEAN)
  - processing_status (ENUM: 'pending', 'processing', 'completed', 'failed')
  - error_message (TEXT, nullable)
  - created_at, updated_at, deleted_at

itineraries:
  - id (UUID, PK)
  - trip_id (UUID, FK → trips.id)
  - reel_id (UUID, FK → reels.id, nullable)
  - name (VARCHAR)
  - status (ENUM: 'draft', 'confirmed', 'archived')
  - planned_date (DATE, nullable)
  - created_at, updated_at, deleted_at

locations (cache table, no soft delete):
  - id (UUID, PK)
  - name (VARCHAR)
  - category (VARCHAR)
  - lat (DECIMAL)
  - lng (DECIMAL)
  - city (VARCHAR, nullable)
  - country (VARCHAR, nullable)
  - google_place_id (VARCHAR, unique)
  - cached_at (TIMESTAMP)
  - expires_at (TIMESTAMP)

stops:
  - id (UUID, PK)
  - itinerary_id (UUID, FK → itineraries.id)
  - location_id (UUID, FK → locations.id)
  - order_index (INT)
  - user_notes (TEXT, nullable)
  - created_at, deleted_at

location_extractions (audit):
  - id (UUID, PK)
  - reel_id (UUID, FK → reels.id)
  - raw_text (VARCHAR)
  - resolved_location_id (UUID, FK → locations.id, nullable)
  - confidence (TEXT: 'high', 'medium', 'low', 'ambiguous')
  - user_confirmed (BOOLEAN)
  - user_removed (BOOLEAN)
  - created_at

rejected_reel_urls (cache):
  - url (VARCHAR, PK)
  - reason (VARCHAR)
  - created_at
```

### Storage
- `trip-covers` bucket (public, 5MB limit, jpeg/png/webp)

### Triggers
- `on_auth_user_created` — auto-creates profile on signup
- `profiles_updated_at` — auto-updates updated_at timestamp

---

## API Design (Backend)

### Reel Processing

**POST /process-reel** — Start reel processing job
```typescript
// Request
{ url: string; tripId: string; userId: string }
// Response (202)
{ jobId: string }
```
- Validates URL (TikTok/Instagram regex), trip ownership, monthly limit, uniqueness
- Deduplication: if URL already processed elsewhere, reuses data (isReusing flag)

**GET /job/:id** — Poll processing status
```typescript
// Response
{
  status: 'processing' | 'completed' | 'failed';
  progress?: { step: string; percent: number; isReusing?: boolean };
  result?: { reelId: string; transcript: string; isTravelReel?: boolean; locations?: ExtractedLocation[] };
  error?: string;
}
```

### Locations

**POST /reels/:reelId/locations** — Add custom location to reel
```typescript
// Request
{ name: string; tripId: string; userId: string }
// Response
{ location: { rawText: string; resolvedLocation: ResolvedLocation } }
```

### Itineraries

**POST /itineraries** — Create optimized itinerary from confirmed extractions
**POST /itineraries/confirm** — Create itinerary with explicit stop list + order
**GET /itineraries** — List itineraries for a trip (with categories, stop counts)
**GET /itineraries/:id** — Get single itinerary with stops and distances
**PATCH /itineraries/:id** — Update name or planned_date

### Stops (Edit Mode)

**POST /itineraries/:id/stops** — Add stop to itinerary
**DELETE /itineraries/:id/stops/:stopId** — Remove stop (soft-delete + re-index)
**PATCH /itineraries/:id/stops/reorder** — Reorder stops by array of stopIds

### Scout AI

**POST /chat** — Scout AI chat (requires Bearer token auth)
```typescript
// Request
{ message: string; sessionId?: string; tripContext?: { tripId: string }; confirmAction?: boolean }
// Response
{ response: string; sessionId: string; pendingAction?: PendingAction }
```
- Rate limited: 20 msgs/min per user
- Input guardrails: prompt injection + topic boundary checks

### Health

**GET /health** — Health check

---

## External API Configuration

### OpenAI Whisper API
```typescript
model: 'whisper-1'
max_file_size: 25MB
cost: ~$0.006/minute
```

### OpenAI gpt-4o-mini (Location Extraction + Scout AI)
```typescript
model: 'gpt-4o-mini'
// Location extraction: function calling with structured JSON output
// Scout AI: LangGraph agent with 6 tool bindings
cost: ~$0.002/reel (extraction), ~$0.001/chat message
```

### Google Places API
```typescript
// Text Search API v1 for geocoding (with country bounding box bias)
// Place Autocomplete for frontend search modal
// Cache results with 60-day expiry
// Cost: ~$0.034/lookup
```

---

## Scout AI Agent

### Architecture
- **Framework:** LangGraph StateGraph (start → agent → tools → agent loop → end)
- **Model:** gpt-4o-mini with tool binding
- **State:** messages, userId, activeTripId, activeTripName, isDraftMode

### Tools (6)
1. `get_user_trips` — List user's trips
2. `get_trip_details` — Get trip + itineraries
3. `get_itinerary_details` — Get itinerary + stops with locations
4. `search_nearby_places` — Google Places search for POIs
5. `add_stop_to_itinerary` — Propose stop addition (requires user confirmation)
6. `remove_stop_from_itinerary` — Propose stop removal (requires user confirmation)

### Sessions
- In-memory Map with 30-minute TTL
- 15-message window with automatic summarization via gpt-4o-mini
- Cleanup every 5 minutes

### Guardrails
- Prompt injection detection (instruction overrides, persona hijacking, delimiter injection)
- Topic boundary enforcement (blocks non-travel requests)
- Input sanitization (zero-width chars, whitespace normalization)

### Rate Limiting (per-user, sliding window)
- `chatRateLimiter`: 20 messages/min
- `searchPlacesRateLimiter`: 10 searches/min
- `mutationRateLimiter`: 15 add/remove ops/min

### Confirmation Flow
- Add/remove stop actions create a `pendingAction` returned to client
- Client shows confirmation UI, sends `confirmAction: true` to execute

---

## Key Implementation Patterns

### Reel Deduplication
If a URL was already processed successfully in another trip, the backend copies existing transcript + location extractions instead of re-downloading and re-processing. Progress updates include `isReusing: true` flag.

### PendingItineraryContext
Frontend context that holds draft itinerary state between the location validation screen and the itinerary confirmation screen. Prevents data loss during navigation.

### Country Bias in Geocoding
Trip destination is used to create a Google Places `locationBias` rectangle from country bounding boxes (150+ countries in `country-coordinates.ts`). This improves geocoding accuracy for common place names.

### In-Memory Job Store
Jobs stored in a Map with 24-hour TTL and hourly cleanup. Not persisted — if server restarts, in-progress jobs are lost (acceptable for MVP).

### Auth Deep Links
Password recovery and email confirmation use Supabase auth deep links. `_layout.tsx` handles `PASSWORD_RECOVERY` event from `onAuthStateChange` and navigates to reset-password screen.

### Auth State Pattern
`onAuthStateChange` is the single source of truth for user/session. Action-specific loading (`actionLoading`) is separate from auth initialization loading to prevent login loop race conditions.

---

## Implementation Status

### Completed (MVP + Batch 2)
- **Phase 1:** Project Setup & Auth (email/password + Google OAuth)
- **Phase 2:** Trip Management CRUD (with destination, dates, cover image)
- **Phase 3:** Backend — Video Download & Transcription (Fastify + yt-dlp + Whisper)
- **Phase 4:** Backend — Location Extraction (gpt-4o-mini + Google Places + deduplication)
- **Phase 5:** Reel Processing UI (URL input, progress screen, job polling)
- **UI/UX Migration:** Full design token system, Plus Jakarta Sans, Lucide icons, spring animations
- **Phase 6:** Location Validation UI (checklist, search modal, external Google Maps)
- **Phase 7:** Itinerary Generation & Display (nearest-neighbor + 2-opt, timeline, edit mode)
- **Phase 8:** Share to TravelReel (expo-share-intent, TripPickerModal)
- **Scout AI v1:** LangGraph agent with 6 tools, sessions, guardrails, rate limiting
- **Batch 2 Feature 1:** Fix Auth Login Loop (race condition fix)
- **Batch 2 Feature 3:** Forgot Password Flow (reset email + deep link)
- **Batch 2 Features 4-5 (partial):** Trip Detail + Itinerary Detail refactors (planned_date, ItineraryCard, StatsCards, StopCard refactor, edit mode with drag-and-drop)

### In Progress / Pending
- **Batch 2 Feature 2:** Google OAuth Icon Refactor
- **Batch 2 Feature 5.4-5.5:** Floating Action Bar + Full Assembly
- **Feature 9:** Settings & Polish (onboarding, settings, rate limit UI)
- **Analytics:** Mixpanel (not yet implemented)
- **CI/CD:** GitHub Actions (not yet implemented)

---

## Critical Rules & Constraints

### TypeScript
- Strict mode enabled
- No `any` types except where absolutely necessary
- Define interfaces for all data structures
- Use Zod for runtime validation (backend request/response schemas)

### Supabase / Database
- Implement RLS policies before building UI features
- Never query database directly from frontend (use Supabase client)
- Use soft deletes (`deleted_at`) for trips/reels/itineraries
- Cache Google Places results aggressively (60 days)

### API Costs
- Track all external API calls
- Target: <$10/100 reels processed
- OpenAI Whisper: ~$0.006/min
- OpenAI gpt-4o-mini: ~$0.002/reel
- Google Places: ~$0.034/lookup

### Error Handling
- All API calls must have try/catch
- Display user-friendly error messages
- Implement retry logic for transient failures (exponential backoff in `utils/retry.ts`)
- HTTP status codes: 400, 401, 403, 404, 409 (duplicate), 422 (not travel), 429 (rate limit), 500

### Testing
- Write unit tests for all business logic
- Write integration tests for API endpoints
- Test RLS policies with different user contexts
- Frontend: `npx jest --no-cache` (from travel-reel/)
- Backend: `npx jest` (from backend/)
- Type checking: `npx tsc --noEmit`

### Performance
- Lazy load screens and components
- Cache API responses aggressively
- Use React.memo for expensive components

### Security
- Never expose API keys in frontend
- Validate all user inputs
- Implement rate limiting on backend (chat endpoint)
- Use HTTPS for all API calls
- JWT auth middleware for protected endpoints

---

## MVP Scope Exclusions

**Not included in MVP:**
- Push notifications
- Offline support
- Duration estimates for stops
- Email verification
- Multi-day itinerary optimization (user creates separate itineraries per day)
- Social features (sharing, following)
- Premium features (unlimited reels, advanced routing)

---

## Testing Strategy

### Current Coverage
- **Frontend:** ~30 test files, 150+ tests across 14+ suites
- **Backend:** ~12 test files, 49+ tests across unit + integration suites
- **Pre-existing TS issues:** setTimeout type in SearchLocationModal.tsx and DestinationInput.tsx (unrelated)

### Unit Tests (Jest)
- Auth flow (signup, login, logout, forgot password)
- Trip CRUD operations
- Nearest-neighbor + 2-opt algorithm
- Rate limit logic
- Soft delete behavior
- Location extraction parsing
- Places geocoding + caching
- Scout AI guardrails + rate limiting

### Integration Tests
- Backend API endpoints (process-reel, itineraries, chat)
- Supabase RLS policies

### Test Commands
```bash
# Frontend (from travel-reel/)
npx jest --no-cache
npx jest __tests__/specific-test.test.ts --no-cache

# Backend (from backend/)
npx jest

# Type checking (from travel-reel/)
npx tsc --noEmit
```

---

## Resolved Issues & Learnings

| Issue | Resolution |
|-------|------------|
| yt-dlp TikTok JS challenge page | Added `--sleep-requests 1` flag + Dockerfile installs from GitHub master for native JS challenge solver |
| yt-dlp stdout pollution breaks JSON | Added `noprogress: True` + custom `_SilentLogger` class in Python script |
| yt-dlp `max_downloads: 1` throws after success | Added separate `MaxDownloadsReached` exception handler |
| react-native-maps incompatible with Expo Go | Removed entirely — locations open in external Google Maps via Linking |
| Auth login loop (loading spinner stuck) | Separated `actionLoading` from `initialized` state; `onAuthStateChange` is sole source of truth |
| Google OAuth profile shows "Unknown" | Converted useAuth from standalone hook to Context (`AuthContext`) for shared state |
| gpt-4o-mini used instead of Claude for extraction | Cost decision — gpt-4o-mini is cheaper and works well with function calling for structured output |

---

## Development Workflow

### When Building Each Feature:
1. Use **Plan Mode** to ask clarifying questions
2. Write code following TypeScript strict mode
3. Write tests as you build (not after)
4. Run tests locally to verify
5. **Update progress.md** — Mark feature complete, update tests, document what was tested
6. Commit to git after each feature
7. Document learnings if you find bugs

### Progress Tracking:
- **CRITICAL:** Update `progress.md` after completing each feature
- Mark feature status as Complete
- Mark "Tested" as complete
- Check off all completion criteria
- List what tests were run
- Update "Current Feature" and "Completed Features" count
- Feature-by-feature — no skipping ahead

### Self-Healing:
- When you find bugs, fix the code AND update relevant documentation
- Update workflows if requirements were unclear

---

## File Naming Conventions

- **Screens (Expo Router):** lowercase kebab-case: `login.tsx`, `add-reel.tsx`, `forgot-password.tsx`
- **Dynamic routes:** bracket notation: `[id].tsx`
- **Components:** PascalCase: `TripCard.tsx`, `StopCard.tsx`, `SearchLocationModal.tsx`
- **Hooks:** camelCase with `use` prefix: `useAuth.ts`, `useTrips.ts`
- **Services (frontend):** camelCase: `supabase.ts`, `api.ts`
- **Services (backend):** kebab-case with `.service.ts`: `job.service.ts`, `places.service.ts`
- **Types:** kebab-case with `.types.ts`: `database.types.ts`, `api.types.ts`
- **Tests:** Same as file being tested with `.test.ts` suffix

---

**You are now ready to build Reelify. Follow the progress tracker, test as you go, and ask clarifying questions when needed.**
