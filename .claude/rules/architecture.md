# Architecture & Project Structure

## Monorepo Layout (3 independent packages)

```
travel-reel/                          # Expo/React Native frontend
├── app/                              # Expo Router screens
│   ├── (auth)/                       # login, signup, forgot-password, reset-password
│   ├── (tabs)/                       # Home (trip list), Scout AI chat, Profile
│   ├── trip/[id].tsx                 # Trip detail (itineraries + places + maps)
│   ├── itinerary/[id].tsx            # Itinerary detail (timeline, edit mode, drag-drop, Scout drawer)
│   ├── add-reel.tsx                  # URL input + paste-from-clipboard
│   ├── processing.tsx                # Job polling + progress + location validation
│   ├── save-places.tsx               # Save extracted places to trip
│   ├── new-trip.tsx                  # Create trip form
│   ├── onboarding.tsx                # Onboarding slides
│   ├── +native-intent.tsx            # Share intent handler
│   └── _layout.tsx                   # Root: auth guard, share intent, AI consent modal, PostHog
├── components/
│   ├── common/                       # Button, Card, Input, GoogleIconButton, AppleIconButton
│   ├── features/                     # 37+ components (see barrel export: components/features/index.ts)
│   │   ├── TripCard, ItineraryCard, StopCard, PlaceCard, LocationCard
│   │   ├── ItineraryMapView, TripMapView, CustomMapMarker, PlaceMapMarker
│   │   ├── SearchLocationModal, TripPickerModal, ConfirmItineraryModal, EditTripModal
│   │   ├── ChatBubble, ChatInput, ActionCard, ScoutChatDrawer
│   │   ├── CollapsibleDayCard, DetourSuggestionsCard, AddPlaceConfirmModal
│   │   ├── FloatingActionButton, FloatingActionBar, StatsCards, ItineraryStatsBar
│   │   ├── ProcessingAnimation, BoardingPassAnimation, AnimatedSplash
│   │   ├── AIConsentModal, OnboardingSlide, EmptyState, CategoryBadge
│   │   └── DatePickerModal, AddStopButton, BoardingPassCard, MapViewContainer
│   ├── navigation/                   # BottomNav (glass morphism)
│   └── ui/                           # CoverImagePicker, DatePicker, DestinationInput
├── contexts/
│   ├── AuthContext.tsx                # Auth state (single source of truth for user/session/profile)
│   └── PendingItineraryContext.tsx    # Draft itinerary state between screens
├── hooks/
│   ├── useAuth.ts                    # Re-export from AuthContext
│   ├── useTrips.ts                   # Trip CRUD + cover image upload
│   ├── useItinerary.ts              # Itinerary fetch + edit (stops, days, reorder, move)
│   ├── useLocations.ts              # Location validation (confirm, add, remove)
│   ├── useProcessReel.ts            # Reel submission + job polling
│   ├── useChat.ts                   # Scout AI chat + pending actions
│   ├── useTripPlaces.ts             # Trip places CRUD
│   ├── useDetourSuggestions.ts      # "On-the-way" place suggestions (haversine, 1km threshold)
│   └── useShareHandler.ts           # Share intent URL handling
├── services/
│   ├── supabase.ts                  # Supabase client (AsyncStorage, auto-refresh)
│   └── api.ts                       # Backend HTTP client (all endpoints, dynamic auth headers)
├── types/
│   ├── database.types.ts            # Auto-generated Supabase schema types
│   ├── api.types.ts                 # API response types (ExtractedLocation, ItineraryResponse, etc.)
│   └── chat.types.ts                # ChatMessage, PendingAction, ActionState, TripContext
├── utils/
│   ├── routing.ts                   # Haversine + nearest-neighbor + 2-opt + optimal insertion
│   ├── url-validation.ts            # TikTok/Instagram URL regex validation
│   ├── categories.ts                # Google Place type → app category mapping (70+ types)
│   ├── place-details.ts             # Google Places API v1 fetch + address parsing
│   ├── google-headers.ts            # Headers that identify the app to Google Places
│   └── pending-places.ts            # In-memory cache for places between screens
├── constants/                       # Design token system
│   ├── colors.ts, typography.ts (Plus Jakarta Sans), spacing.ts (8-based grid)
│   ├── shadows.ts, borderRadius.ts, gradients.ts, animations.ts (springs, durations)
│   └── index.ts                     # Barrel with theme object + helpers
└── __tests__/                       # 46 test files (Jest + React Testing Library)

backend/                             # Node.js API (Fastify 5.2.1)
├── src/
│   ├── index.ts                     # Entry point (yt-dlp check + server start)
│   ├── app.ts                       # Fastify setup: CORS, health check, all route registrations
│   ├── config/env.ts                # Zod env validation
│   ├── config/models.ts             # AI model names (TEXT_MODEL, TRANSCRIPTION_MODEL)
│   ├── middleware/auth.ts           # JWT auth middleware (Supabase)
│   ├── routes/
│   │   ├── process-reel.ts          # POST /process-reel
│   │   ├── job.ts                   # GET /job/:id
│   │   ├── locations.ts             # POST /reels/:reelId/locations
│   │   ├── itineraries.ts           # Itinerary + stop + day CRUD (14 endpoints)
│   │   ├── places.ts                # Trip places CRUD
│   │   ├── account.ts               # Apple token exchange + account deletion
│   │   ├── photos.ts                # Place photos without exposing Google's key
│   │   └── chat.ts                  # Proxy to Python Scout AI service
│   ├── services/
│   │   ├── job.service.ts           # In-memory job store (24h TTL, hourly cleanup)
│   │   ├── ytdlp.service.ts         # Video download + subtitle detection + metadata
│   │   ├── whisper.service.ts       # OpenAI transcription (gpt-transcribe)
│   │   ├── anthropic.service.ts     # Claude client + callTool helper (forced tool call)
│   │   ├── vision.service.ts        # Frame extraction (ffmpeg, max 1920 px) + Claude overlay text reading
│   │   ├── classification.service.ts # Claude reel type classification (5 types)
│   │   ├── location-extraction.service.ts # Claude tool use (5 extraction types)
│   │   ├── places.service.ts        # Google Places Text Search API v1
│   │   ├── supabase.service.ts      # Database operations (service_role)
│   │   ├── itinerary.service.ts     # Itinerary CRUD + route optimization
│   │   ├── trip-places.service.ts   # Bulk save/list/delete trip places
│   │   └── apple.service.ts         # Apple OAuth code exchange + token revocation
│   ├── types/
│   │   ├── api.types.ts             # Request/response Zod schemas
│   │   └── job.types.ts             # Job, JobResult, ExtractedLocation types
│   ├── utils/
│   │   ├── routing.ts               # Haversine + nearest-neighbor + 2-opt
│   │   ├── retry.ts                 # Exponential backoff retry
│   │   ├── reel-url.ts              # Same link for every share of a reel
│   │   ├── photo-link.ts            # Signed links to place photos
│   │   ├── categories.ts            # Google Place type → app category
│   │   └── country-coordinates.ts   # 150+ country bounding boxes
│   ├── prompts/
│   │   ├── classification.ts        # Reel type + travel validation prompt (5 types)
│   │   └── location-extraction.ts   # Multi-type extraction prompt (5 reel types)
│   └── scripts/
│       └── download_audio.py        # yt-dlp Python wrapper
├── tests/                           # Jest: unit/ + integration/
├── Dockerfile                       # Multi-stage: Node 26 builder + Node 26 + Python3 + yt-dlp + ffmpeg
├── railway.json                     # Railway: Dockerfile builder
└── package.json

backend-python/                      # Python API (Scout AI only)
├── app/
│   ├── main.py                      # FastAPI entry + CORS
│   ├── config.py                    # Pydantic settings + SCOUT_MODEL
│   ├── middleware/auth.py           # JWT auth (trusts X-User-Id from Node proxy)
│   ├── routes/chat.py               # POST /chat endpoint
│   ├── services/
│   │   ├── supabase_service.py      # Database operations
│   │   └── places_service.py        # Google Places search
│   ├── agent/
│   │   ├── llm.py                   # create_llm(): Claude client for Scout
│   │   ├── graph.py                 # LangGraph StateGraph (Claude Haiku 5.5)
│   │   ├── state.py                 # AgentState TypedDict
│   │   ├── session.py               # In-memory sessions (30-min TTL, Claude summarization)
│   │   ├── prompts.py               # System prompt
│   │   ├── actions.py               # Execute confirmed batch mutations
│   │   ├── guardrails.py            # Hybrid guardrails (regex + LLM topic classification)
│   │   ├── rate_limiter.py          # Sliding-window per-user rate limiter
│   │   └── tools/                   # 9 tools
│   │       ├── get_user_trips.py, get_trip_details.py, get_itinerary_details.py
│   │       ├── get_trip_places.py, search_nearby_places.py
│   │       ├── add_stop.py, remove_stop.py, create_itinerary.py, move_stop.py
│   └── types/chat.py
├── tests/                           # pytest: unit/ + integration/
├── Dockerfile                       # Python 3.11-slim + uvicorn
├── railway.json                     # Railway: Dockerfile + uvicorn start command
├── requirements.txt                 # Exact versions installed in production
└── pyproject.toml                   # Python >= 3.11, fastapi, langgraph, langchain-anthropic, supabase
```

## External API Configuration

| API | Model/Version | Cost |
|-----|--------------|------|
| OpenAI (transcription only) | gpt-transcribe, max 25MB | ~$0.006/min |
| Anthropic (extraction + classification + vision) | claude-haiku-5-5 | ~$0.004/reel (max seen $0.0095) |
| Anthropic (Scout agent + session summarization + guardrails) | claude-haiku-5-5 | $0.10 / $0.50 per MTok in/out, 5x above 100K prompt tokens |
| Google Places Text Search API v1 | With country bounding box bias | ~$0.034/lookup |
| Google Places Autocomplete | Frontend search modal | Per-request |

## App Categories

8 categories: `gastronomy`, `landmarks`, `culture`, `activities`, `shopping`, `nightlife`, `nature`, `destination`

Mapped from 70+ Google Places types in `utils/categories.ts`.
