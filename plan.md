# Travel Reel - Implementation Plan

## Overview
Build a mobile app (iOS + Android) that converts TikTok/Instagram travel reels into optimized day itineraries.

---

## Tech Stack (Confirmed)

| Layer | Technology |
|-------|------------|
| Mobile | Expo / React Native (fresh project) |
| Navigation | React Navigation (bottom tabs + nested stacks) |
| Maps | react-native-maps (Google Maps) |
| Styling | Custom styled components (travel/adventure theme) |
| Auth | Supabase Auth (email/password + Google OAuth) |
| Database | Supabase PostgreSQL |
| Backend API | Node.js (Express/Fastify) on Railway |
| Video Download | yt-dlp (server-side) |
| Transcription | OpenAI Whisper API |
| Location Extraction | Claude API (tool use / function calling) |
| Geocoding | Google Places API (30-90 day cache) |
| Routing | Nearest-neighbor algorithm (custom implementation) |
| Analytics | Mixpanel |
| CI/CD | GitHub Actions |
| Testing | Jest (unit + integration) |

---

## Key Decisions Summary

### UX Decisions
- **Reel processing**: Blocking with progress indicators (user waits on screen)
- **Location validation**: Checklist + map view, ambiguous locations flagged for user action
- **Adding locations**: Search bar with Google Places autocomplete
- **Reordering stops**: Edit mode toggle → drag-and-drop
- **Onboarding**: 3-4 screen feature walkthrough, then trip creation
- **Empty states**: Onboarding prompt with "Add your first reel" CTA
- **Long reels (15+ stops)**: Show all locations, warn about day length

### Data Decisions
- **Rejected reels**: Cache URL to prevent re-processing same reel
- **Soft deletes**: `deleted_at` column for traceability, hard delete for GDPR requests
- **Location cache**: 30-90 day expiry, re-validate with Google Places
- **Rate limits**: 10 reels/month free tier, warn when approaching, hard block when exceeded
- **Usage counting**: Only successful reel processing counts toward limit

### MVP Scope Exclusions
- No push notifications
- No offline support
- No duration estimates for stops
- No email verification
- No multi-day itinerary optimization (user creates separate itineraries per day)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        MOBILE APP (Expo)                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │   Auth UI   │  │   Trip UI   │  │    Itinerary Editor     │ │
│  │ (Supabase)  │  │  (CRUD)     │  │  (Map + Checklist)      │ │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │
         ┌────────────────────┴────────────────────┐
         ▼                                         ▼
┌─────────────────────┐               ┌─────────────────────────┐
│   SUPABASE          │               │   RAILWAY BACKEND       │
│  ┌───────────────┐  │               │  ┌───────────────────┐  │
│  │ Auth          │  │               │  │ POST /process-reel│  │
│  │ Database (PG) │  │               │  │   - yt-dlp        │  │
│  │ RLS Policies  │  │               │  │   - Whisper API   │  │
│  └───────────────┘  │               │  │   - Claude API    │  │
└─────────────────────┘               │  │   - Places API    │  │
                                      │  └───────────────────┘  │
                                      └─────────────────────────┘
```

---

## Database Schema

### Tables (with soft delete support)

```sql
-- users (managed by Supabase Auth, extend with profile)
profiles:
  - id (UUID, FK → auth.users.id)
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
  - resolved_location_id (UUID, FK, nullable)
  - confidence (ENUM: 'high', 'medium', 'low', 'ambiguous')
  - user_confirmed (BOOLEAN)
  - user_removed (BOOLEAN)
  - created_at

rejected_reel_urls (cache to skip reprocessing):
  - url (VARCHAR, PK)
  - reason (VARCHAR)
  - created_at
```

---

## Implementation Phases

### Phase 1: Project Setup & Auth (Week 1)

**Tasks:**
1. Initialize Expo project with TypeScript
2. Set up project structure (screens, components, services, hooks)
3. Configure React Navigation (bottom tabs + stacks)
4. Set up Supabase project (create tables, enable RLS)
5. Implement auth flow:
   - Email/password signup/login
   - Google OAuth
   - Session persistence
6. Create basic profile screen
7. Set up Mixpanel SDK
8. Set up Jest with React Native Testing Library

**Files to create:**
- `app/` - Expo Router structure
- `components/` - Reusable UI components
- `services/supabase.ts` - Supabase client
- `services/api.ts` - Backend API client
- `hooks/useAuth.ts` - Auth state hook
- `types/` - TypeScript interfaces

---

### Phase 2: Trip Management (Week 2)

**Tasks:**
1. Build Home screen (list of trips)
2. Build Trip detail screen (list of itineraries)
3. Implement trip CRUD operations
4. Add empty state with onboarding prompt
5. Implement soft delete for trips
6. Add pull-to-refresh

**Screens:**
- `HomeScreen` - Trip list with FAB to create
- `TripDetailScreen` - Itineraries list + "Add Reel" button
- `CreateTripModal` - Name + description form

---

### Phase 3: Backend Setup (Week 2-3)

**Tasks:**
1. Initialize Node.js project (Express or Fastify)
2. Set up Railway deployment
3. Configure yt-dlp installation
4. Implement endpoints:
   - `POST /process-reel` - Accepts URL, returns job ID
   - `GET /job/:id` - Poll for processing status
5. Implement video download with yt-dlp
6. Integrate OpenAI Whisper API
7. Integrate Claude API with tool use for location extraction
8. Integrate Google Places API
9. Implement rejected URL cache check
10. Set up GitHub Actions for backend

**API Contract:**
```typescript
POST /process-reel
Request: { url: string, tripId: string, userId: string }
Response: { jobId: string }

GET /job/:id
Response: {
  status: 'processing' | 'completed' | 'failed',
  progress?: { step: string, percent: number },
  result?: {
    transcript: string,
    isTravelReel: boolean,
    locations: Array<{
      rawText: string,
      confidence: 'high' | 'medium' | 'low' | 'ambiguous',
      resolvedLocation?: {
        name: string,
        lat: number,
        lng: number,
        placeId: string,
        category: string
      }
    }>
  },
  error?: string
}
```

---

### Phase 4: Reel Processing Flow (Week 3-4)

**Tasks:**
1. Build "Add Reel" screen with URL input
2. Implement deep link handling (TikTok/Instagram share)
3. Build processing status screen with progress steps:
   - Downloading video...
   - Transcribing audio...
   - Analyzing content...
   - Extracting locations...
4. Handle rejection flow (not travel-related)
5. Handle download failures with retry option
6. Track usage against monthly limit

**Screens:**
- `AddReelScreen` - URL input + paste from clipboard
- `ProcessingScreen` - Progress indicator with steps

---

### Phase 5: Location Validation UI (Week 4-5)

**Tasks:**
1. Build location validation screen (checklist + map)
2. Display extracted locations with confidence indicators
3. Flag ambiguous locations for user attention
4. Implement location search with Google Places autocomplete
5. Allow user to:
   - Confirm locations (tap checkbox)
   - Edit ambiguous locations (search replacement)
   - Delete incorrect locations (swipe to remove)
   - Add missing locations (search + add)
6. Implement "Validate All" action to proceed

**Screens:**
- `ValidateLocationsScreen` - Split view (list + map)
- `SearchLocationModal` - Autocomplete search

---

### Phase 6: Itinerary Generation & Display (Week 5-6)

**Tasks:**
1. Implement nearest-neighbor routing algorithm
2. Build itinerary view screen (ordered list + map with route)
3. Show travel time between stops (straight-line estimate for MVP)
4. Implement edit mode with drag-and-drop reordering
5. Allow adding notes to stops
6. Implement confirm/save itinerary
7. Handle 15+ locations warning

**Screens:**
- `ItineraryScreen` - Map + ordered stop list
- `StopDetailModal` - Notes, edit, delete

**Algorithm (nearest-neighbor):**
```typescript
function optimizeRoute(locations: Location[]): Location[] {
  if (locations.length <= 1) return locations;

  const result = [locations[0]]; // Start with first location
  const remaining = new Set(locations.slice(1));

  while (remaining.size > 0) {
    const current = result[result.length - 1];
    let nearest = null;
    let minDist = Infinity;

    for (const loc of remaining) {
      const dist = haversineDistance(current, loc);
      if (dist < minDist) {
        minDist = dist;
        nearest = loc;
      }
    }

    result.push(nearest);
    remaining.delete(nearest);
  }

  return result;
}
```

---

### Phase 7: Polish & Launch Prep (Week 6-7)

**Tasks:**
1. Build 3-4 screen onboarding walkthrough
2. Implement settings screen (logout, delete account)
3. Add rate limit UI (show remaining reels)
4. Error handling and edge cases
5. Loading states and skeletons
6. Travel/adventure theme styling (colors, typography)
7. App icons and splash screen
8. Write unit tests for critical flows
9. Manual E2E testing
10. Prepare App Store / Play Store listings

---

## External API Configuration

### OpenAI Whisper
- Model: `whisper-1`
- Cost: ~$0.006/minute of audio
- Max file size: 25MB

### Claude API (Location Extraction)
- Model: `claude-sonnet-4-20250514` (balance of cost/quality)
- Use tool_use for structured output:
```typescript
tools: [{
  name: "extract_locations",
  description: "Extract travel locations from transcript",
  input_schema: {
    type: "object",
    properties: {
      is_travel_related: { type: "boolean" },
      locations: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            category: { type: "string" },
            confidence: { enum: ["high", "medium", "low", "ambiguous"] },
            context: { type: "string" }
          }
        }
      }
    }
  }
}]
```

### Google Places API
- Use Place Autocomplete for search
- Use Place Details for lat/lng
- Cache results with 60-day expiry

---

## Risk Mitigations

| Risk | Mitigation |
|------|------------|
| yt-dlp breaks with platform updates | Monitor for updates, have fallback to manual transcript paste |
| High API costs | Usage tracking, rate limits, cache aggressively |
| Claude extracts wrong locations | User validation step, confidence flagging |
| Google Places rate limits | Aggressive caching, batch requests |
| App Store rejection | Follow guidelines, no scraping claims in description |
