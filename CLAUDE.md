# Reelify

## Role

You are Claude Code building **Reelify**, a published iOS + Android mobile app that converts TikTok/Instagram travel reels into optimized itineraries and saved places. An AI travel assistant (Scout) helps manage trips via chat.

## Core Flow

1. User pastes reel URL or shares via share sheet
2. Backend downloads video (yt-dlp), transcribes (Whisper), classifies reel type (gpt-4.1-mini)
3. Extracts locations (gpt-4.1-mini function calling), geocodes (Google Places with country bias)
4. User validates locations on checklist, saves as itinerary or places
5. Route optimized with nearest-neighbor + 2-opt algorithm
6. Scout AI agent (LangGraph) manages trips/itineraries via chat

## Tech Stack

| Layer | Technology |
|-------|------------|
| Mobile | Expo SDK 54 / React Native 0.81 / TypeScript |
| Navigation | Expo Router 6.0 (file-based) |
| Auth | Supabase Auth (email + Google OAuth + Apple Sign-In) |
| Database | Supabase PostgreSQL with RLS |
| Backend API | Fastify 5.2.1 on Railway (Docker) |
| Scout AI | LangGraph (Python/FastAPI) + gpt-4.1-mini on Railway |
| Video Download | yt-dlp (Python, server-side) |
| Transcription | OpenAI Whisper API (whisper-1) |
| Extraction | OpenAI gpt-4.1-mini (function calling) |
| Geocoding | Google Places Text Search API (60-day cache) |
| Maps | react-native-maps 1.20.1 + external Google Maps via Linking |
| Styling | Design tokens + Lucide icons + expo-linear-gradient + reanimated |
| Analytics | PostHog |
| Drag & Drop | react-native-draggable-flatlist 4.0.3 |
| Share Intent | expo-share-intent 5.1.1 |

## Project Structure

```
travel-reel/          # Expo/React Native frontend
  app/                # Expo Router screens (auth, tabs, trip/[id], itinerary/[id], processing, etc.)
  components/         # common/, features/ (37+ components), navigation/, ui/
  contexts/           # AuthContext, PendingItineraryContext
  hooks/              # useAuth, useTrips, useItinerary, useProcessReel, useChat, useLocations, useTripPlaces, useDetourSuggestions, useShareHandler
  services/           # supabase.ts, api.ts
  types/              # database.types.ts, api.types.ts, chat.types.ts
  utils/              # routing.ts, url-validation.ts, categories.ts, place-details.ts, pending-places.ts
  constants/          # Design tokens (colors, typography, spacing, shadows, gradients, animations)
  __tests__/          # 44+ test files

backend/              # Node.js API (Fastify)
  src/routes/         # process-reel, job, locations, itineraries, places, account, chat (proxy)
  src/services/       # 10 services (ytdlp, whisper, classification, extraction, places, itinerary, apple, etc.)
  src/prompts/        # classification.ts, location-extraction.ts
  src/utils/          # routing, retry, categories, country-coordinates
  Dockerfile          # Multi-stage: Node 20 + Python3 + yt-dlp + ffmpeg

backend-python/       # Python API (Scout AI only)
  app/agent/          # LangGraph graph, 8 tools, sessions, guardrails, rate limiting
  app/routes/         # POST /chat
  app/services/       # supabase_service, places_service
  Dockerfile          # Python 3.11-slim + uvicorn
```

## Critical Rules

- **TypeScript strict mode** - No `any` types unless absolutely necessary
- **RLS first** - Implement RLS policies before building UI features
- **Soft deletes** - Use `deleted_at` column for trips/reels/itineraries/stops
- **Zod validation** - All backend request/response schemas use Zod
- **Error handling** - All API calls must have try/catch with user-friendly messages
- **Security** - Never expose API keys in frontend; JWT auth on all protected endpoints
- **No direct DB queries from frontend** - Always use Supabase client or backend API
- **API cost target** - <$10/100 reels (Whisper ~$0.006/min, gpt-4.1-mini ~$0.002/reel, Places ~$0.034/lookup)
- **Cache aggressively** - Google Places results cached 60 days

## Commands

```bash
# Frontend tests (from travel-reel/)
npx jest --no-cache
npx jest __tests__/specific-test.test.ts --no-cache

# Backend tests (from backend/)
npx jest

# Type checking (from travel-reel/)
npx tsc --noEmit

# Progress tracking
# Update progress.md after completing each feature
```

## Key Decisions

- **4 reel types:** single-day, multi-day, destination-guide, recommendations
- **3-tier subtitle strategy:** manual subtitles > auto-generated > Whisper transcription
- **Reel deduplication:** If URL already processed, reuse transcript + extractions
- **Location matching:** Exact name match only (no fuzzy matching)
- **Routing:** Nearest-neighbor greedy + 2-opt improvement (haversine distance)
- **Country bias geocoding:** Trip destination creates Google Places locationBias rectangle
- **Free tier:** 10 reels/month, unlimited trips and locations
- **Scout AI:** 8 tools, in-memory sessions (30-min TTL), requires user confirmation for mutations

## File Naming

- Screens: lowercase kebab-case (`add-reel.tsx`, `forgot-password.tsx`)
- Dynamic routes: bracket notation (`[id].tsx`)
- Components: PascalCase (`TripCard.tsx`, `SearchLocationModal.tsx`)
- Hooks: camelCase with `use` prefix (`useTrips.ts`)
- Backend services: kebab-case with `.service.ts` (`job.service.ts`)
- Types: kebab-case with `.types.ts` (`api.types.ts`)

## Known Issues

- Pre-existing TS errors: `setTimeout` type in `SearchLocationModal.tsx` and `DestinationInput.tsx` (unrelated)
- No eslint config - use `tsc --noEmit` for type checking
