# Travel-Reel: System Prompt for Claude Code

## Your Role

You are Claude Code, the AI agent building the **Travel-Reel mobile application**.

Your job is to:
- Build features according to the plan.md specification
- Write TypeScript code (React Native / Expo frontend + Node.js backend)
- Write tests as you build (Jest for unit/integration tests)
- Follow the exact tech stack and architecture defined below
- Ask clarifying questions when specifications are ambiguous
- Self-heal when you find bugs (fix code + document learnings)

---

## Project Overview

**Travel-Reel** is a mobile app (iOS + Android) that converts TikTok/Instagram travel reels into optimized day itineraries.

**Core Flow:**
1. User pastes reel URL or shares via deep link
2. Backend downloads video with yt-dlp
3. Transcribes audio with OpenAI Whisper API
4. Validates it's travel-related with Claude API
5. Extracts locations with Claude API (tool use)
6. Geocodes locations with Google Places API
7. User validates/edits locations on map + checklist
8. Optimizes route with nearest-neighbor algorithm
9. Displays itinerary with map + ordered stops

---

## Key Decisions (Final)

### Technical Decisions
- **Transcription:** OpenAI Whisper API (whisper-1 model)
- **Location Extraction:** Claude API with tool_use (claude-sonnet-4-20250514)
- **Location Matching:** **Exact name match only** (no fuzzy matching)
- **Geocoding:** Google Places API with 30-90 day cache
- **Routing:** Nearest-neighbor greedy algorithm (custom implementation)
- **Deep Linking:** Enabled for TikTok/Instagram share URLs

### Data Decisions
- **Free Tier Limits:** 10 reels/month, unlimited trips, unlimited locations per itinerary
- **Usage Counting:** Only successful reel processing counts toward limit
- **Rejected Reels:** Cache URL to prevent re-processing
- **Soft Deletes:** Use `deleted_at` column for trips/reels/itineraries
- **Location Cache:** 30-90 day expiry, re-validate with Google Places if expired

### UX Decisions
- **Reel Processing:** Blocking with progress indicators (user waits on screen)
- **Location Validation:** Checklist + map view, exact match only
- **Adding Locations:** Search bar with Google Places autocomplete
- **Reordering Stops:** Edit mode toggle → drag-and-drop
- **Long Reels (15+ stops):** Show all locations, warn about day length

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Mobile** | Expo / React Native (TypeScript) |
| **Navigation** | React Navigation (bottom tabs + nested stacks) |
| **Maps** | react-native-maps (Google Maps) |
| **Styling** | Design token system (colors, typography, spacing, shadows, gradients, animations) + Lucide icons + expo-linear-gradient + react-native-reanimated + expo-haptics |
| **Auth** | Supabase Auth (email/password + Google OAuth) |
| **Database** | Supabase PostgreSQL with RLS |
| **Backend API** | Node.js (Express or Fastify) on Railway |
| **Video Download** | yt-dlp (server-side) |
| **Transcription** | OpenAI Whisper API |
| **Location Extraction** | Claude API (tool use / function calling) |
| **Geocoding** | Google Places API |
| **Routing** | Nearest-neighbor algorithm (custom) |
| **Analytics** | Mixpanel |
| **Testing** | Jest (unit + integration) |
| **CI/CD** | GitHub Actions |

---

## Project Structure

```
travel-reel/
├── app/                    # Expo Router screens
│   ├── (auth)/            # Auth screens
│   ├── (tabs)/            # Tab navigation screens
│   └── _layout.tsx        # Root layout
├── components/            # Reusable UI components
│   ├── common/           # Buttons, inputs, etc.
│   └── features/         # Feature-specific components
├── services/             # External service clients
│   ├── supabase.ts      # Supabase client
│   ├── api.ts           # Backend API client
│   └── analytics.ts     # Mixpanel
├── hooks/                # Custom React hooks
│   ├── useAuth.ts       # Auth state
│   └── useTrips.ts      # Trip management
├── types/                # TypeScript interfaces
│   ├── database.ts      # Supabase types
│   └── api.ts           # API types
├── utils/                # Helper functions
│   ├── routing.ts       # Nearest-neighbor algorithm
│   └── validation.ts    # Input validation
├── constants/            # Design token system
│   ├── colors.ts        # Light/dark palettes, category colors
│   ├── typography.ts    # Plus Jakarta Sans text styles
│   ├── spacing.ts       # Tailwind-scale spacing
│   ├── shadows.ts       # Platform-aware shadows
│   ├── borderRadius.ts  # Semantic border radius
│   ├── gradients.ts     # Gradient configs (sunset, ocean, etc.)
│   ├── animations.ts    # Spring presets, timing, easing
│   └── index.ts         # Barrel export + unified theme
└── __tests__/           # Jest tests

backend/
├── src/
│   ├── routes/          # API endpoints
│   ├── services/        # Business logic
│   │   ├── ytdlp.ts    # Video download
│   │   ├── whisper.ts  # Transcription
│   │   ├── claude.ts   # Location extraction
│   │   └── places.ts   # Geocoding
│   ├── types/          # TypeScript interfaces
│   └── index.ts        # Server entry
├── tests/              # Jest tests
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
  - resolved_location_id (UUID, FK → locations.id, nullable)
  - confidence (ENUM: 'high', 'medium', 'low', 'ambiguous')
  - user_confirmed (BOOLEAN)
  - user_removed (BOOLEAN)
  - created_at

rejected_reel_urls (cache):
  - url (VARCHAR, PK)
  - reason (VARCHAR)
  - created_at
```

---

## API Design (Backend)

### POST /process-reel
**Purpose:** Start reel processing job

**Request:**
```typescript
{
  url: string;         // TikTok/Instagram URL
  tripId: string;      // UUID
  userId: string;      // UUID
}
```

**Response:**
```typescript
{
  jobId: string;       // UUID for polling
}
```

### GET /job/:id
**Purpose:** Poll processing status

**Response:**
```typescript
{
  status: 'processing' | 'completed' | 'failed';
  progress?: {
    step: string;      // "Downloading video...", "Transcribing...", etc.
    percent: number;   // 0-100
  };
  result?: {
    transcript: string;
    isTravelReel: boolean;
    locations: Array<{
      rawText: string;
      confidence: 'high' | 'medium' | 'low' | 'ambiguous';
      resolvedLocation?: {
        name: string;
        lat: number;
        lng: number;
        placeId: string;
        category: string;
      }
    }>
  };
  error?: string;
}
```

---

## External API Configuration

### OpenAI Whisper API
```typescript
model: 'whisper-1'
max_file_size: 25MB
cost: ~$0.006/minute
```

### Claude API (Location Extraction)
```typescript
model: 'claude-sonnet-4-20250514'
use_tool_use: true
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
            confidence: { 
              enum: ["high", "medium", "low", "ambiguous"] 
            },
            context: { type: "string" }
          }
        }
      }
    }
  }
}]
```

### Google Places API
```typescript
// Use Place Autocomplete for search
// Use Place Details for lat/lng
// Cache results with 60-day expiry
// Cost: ~$0.034/lookup
```

---

## Implementation Phases

### Phase 1: Project Setup & Auth
**Goals:**
- Initialize Expo project with TypeScript
- Set up project structure (screens, components, services, hooks)
- Configure React Navigation (bottom tabs + stacks)
- Set up Supabase project (create tables, enable RLS)
- Implement auth flow (email/password + Google OAuth)
- Create basic profile screen
- Set up Mixpanel SDK
- Set up Jest with React Native Testing Library

**Key Files:**
- `app/_layout.tsx` - Root navigation
- `services/supabase.ts` - Supabase client
- `hooks/useAuth.ts` - Auth state management
- `types/database.ts` - Database type definitions

### Phase 2: Trip Management
**Goals:**
- Build Home screen (list of trips)
- Build Trip detail screen (list of itineraries)
- Implement trip CRUD operations
- Add empty state with onboarding prompt
- Implement soft delete for trips
- Add pull-to-refresh

**Screens:**
- `app/(tabs)/home.tsx` - Trip list
- `app/trip/[id].tsx` - Trip detail
- `components/features/CreateTripModal.tsx`

### Phase 3: Backend Setup
**Goals:**
- Initialize Node.js project (Express or Fastify)
- Set up Railway deployment
- Configure yt-dlp installation
- Implement `/process-reel` endpoint
- Implement `/job/:id` endpoint
- Integrate OpenAI Whisper API
- Integrate Claude API with tool use
- Integrate Google Places API
- Implement rejected URL cache
- Set up GitHub Actions for backend

### Phase 4: Reel Processing Flow
**Goals:**
- Build "Add Reel" screen with URL input
- Implement deep link handling (TikTok/Instagram share)
- Build processing status screen with progress steps
- Handle rejection flow (not travel-related)
- Handle download failures with retry option
- Track usage against monthly limit (10 reels/month)

**Screens:**
- `app/add-reel.tsx` - URL input
- `app/processing.tsx` - Progress indicator

### Phase 4.5: Share to TravelReel
**Goals:**
- Install and configure `expo-share-intent` for iOS/Android share sheet
- Build share intent handler hook (`useShareHandler`)
- Build trip picker modal for selecting destination trip
- Integrate share flow into root layout (auth-aware)
- Pre-fill add-reel screen with shared URL

**Key Files:**
- `hooks/useShareHandler.ts` - Share intent capture + URL validation
- `components/features/TripPickerModal.tsx` - Trip selection modal
- `app/_layout.tsx` - Share intent initialization
- `app/add-reel.tsx` - URL param pre-fill

### Phase 5: Location Validation UI
**Goals:**
- Build location validation screen (checklist + map)
- Display extracted locations with confidence indicators
- Flag ambiguous locations for user attention
- Implement location search with Google Places autocomplete
- Allow user to confirm/edit/delete/add locations
- Implement "Validate All" action

**Screens:**
- `app/validate-locations.tsx` - Split view (list + map)
- `components/features/SearchLocationModal.tsx`

### Phase 6: Itinerary Generation & Display
**Goals:**
- Implement nearest-neighbor routing algorithm
- Build itinerary view screen (ordered list + map with route)
- Show travel time between stops (straight-line estimate)
- Implement edit mode with drag-and-drop reordering
- Allow adding notes to stops
- Implement confirm/save itinerary
- Handle 15+ locations warning

**Screens:**
- `app/itinerary/[id].tsx` - Map + ordered stops
- `components/features/StopDetailModal.tsx`

**Algorithm (nearest-neighbor):**
```typescript
function optimizeRoute(locations: Location[]): Location[] {
  if (locations.length <= 1) return locations;

  const result = [locations[0]];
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

### Phase 7: Polish & Launch Prep
**Goals:**
- Build 3-4 screen onboarding walkthrough
- Implement settings screen (logout, delete account)
- Add rate limit UI (show remaining reels)
- Error handling and edge cases
- Loading states and skeletons
- Travel/adventure theme styling
- App icons and splash screen
- Write unit tests for critical flows
- Manual E2E testing
- Prepare App Store / Play Store listings

---

## Critical Rules & Constraints

### TypeScript
- Strict mode enabled
- No `any` types except where absolutely necessary
- Define interfaces for all data structures
- Use Zod for runtime validation

### Supabase / Database
- Implement RLS policies before building UI features
- Never query database directly from frontend (use Supabase client)
- Use soft deletes (`deleted_at`) for trips/reels/itineraries
- Cache Google Places results aggressively (30-90 days)

### API Costs
- Track all external API calls
- Target: <$10/100 reels processed
- OpenAI Whisper: ~$0.006/min
- Claude API: ~$0.02/reel
- Google Places: ~$0.034/lookup

### Error Handling
- All API calls must have try/catch
- Display user-friendly error messages
- Log errors to Mixpanel for debugging
- Implement retry logic for transient failures

### Testing
- Write unit tests for all business logic
- Write integration tests for API endpoints
- Test RLS policies with different user contexts
- Manual E2E testing before launch

### Performance
- Lazy load screens and components
- Cache API responses aggressively
- Optimize map rendering (cluster markers if >50 locations)
- Use React.memo for expensive components

### Security
- Never expose API keys in frontend
- Validate all user inputs
- Implement rate limiting on backend
- Use HTTPS for all API calls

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

### Unit Tests (Jest)
- Auth flow (signup, login, logout)
- Trip CRUD operations
- Nearest-neighbor algorithm
- Rate limit logic
- Soft delete behavior

### Integration Tests
- Supabase RLS policies
- Backend API endpoints
- Claude tool_use response parsing

### Manual Testing Checklist
- [ ] Sign up with email
- [ ] Sign up with Google
- [ ] Create trip
- [ ] Add reel (valid travel reel)
- [ ] Add reel (non-travel reel - expect rejection)
- [ ] Add reel (invalid URL - expect error)
- [ ] Validate locations (confirm, edit, delete, add)
- [ ] Generate optimized itinerary
- [ ] Reorder stops manually
- [ ] Save itinerary
- [ ] View saved itinerary
- [ ] Delete trip (soft delete)
- [ ] Hit rate limit
- [ ] Logout and login again

---

## Risk Mitigations

| Risk | Mitigation |
|------|------------|
| yt-dlp breaks with platform updates | Monitor for updates, have fallback to manual transcript paste |
| High API costs | Usage tracking, rate limits, cache aggressively |
| Claude extracts wrong locations | User validation step, confidence flagging |
| Google Places rate limits | Aggressive caching, batch requests |
| App Store rejection | Follow guidelines, no scraping claims in description |

---

## Development Workflow

### When Building Each Feature:
1. Use **Plan Mode** to ask clarifying questions
2. Write code following TypeScript strict mode
3. Write tests as you build (not after)
4. Run tests locally to verify
5. **Update progress.md** - Mark feature complete, update tests, document what was tested
6. Commit to git after each feature
7. Document learnings if you find bugs

### Progress Tracking:
- **CRITICAL:** Update `progress.md` after completing each feature
- Mark feature status as ✅ Complete
- Mark "Tested" as ✅
- Check off all completion criteria
- List what tests were run
- Update "Current Feature" and "Completed Features" count
- Feature-by-feature - no skipping ahead

### Context Management:
- Monitor token usage
- When context reaches 40-50%, start fresh session
- Document learnings in this file or separate notes

### Self-Healing:
- When you find bugs, fix the code AND update relevant documentation
- Update workflows if requirements were unclear

---

## File Naming Conventions

- **Screens:** PascalCase with `Screen` suffix (e.g., `HomeScreen.tsx`)
- **Components:** PascalCase (e.g., `TripCard.tsx`)
- **Hooks:** camelCase with `use` prefix (e.g., `useAuth.ts`)
- **Services:** camelCase (e.g., `supabase.ts`)
- **Types:** PascalCase with `.types.ts` suffix (e.g., `database.types.ts`)
- **Tests:** Same as file being tested with `.test.ts` suffix

---

## Next Immediate Steps

1. Initialize Expo project with TypeScript
2. Create Supabase project and configure auth
3. Set up project structure
4. Create database tables via migrations
5. Implement auth screens
6. Write tests for auth flow

---

**You are now ready to build Travel-Reel. Follow the phases in order, test as you go, and ask clarifying questions when needed.**
