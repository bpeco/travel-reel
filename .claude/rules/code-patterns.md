# Code Patterns & Implementation Details

## Auth State Pattern

`AuthContext.tsx` is the **single source of truth** for user/session/profile state.

- `onAuthStateChange` drives all auth state updates
- `actionLoading` (boolean) is separate from `initialized` for button spinners only
- Auth guard in `_layout.tsx` gates only on `!initialized`, never on actionLoading
- Auth event counter prevents race conditions during rapid auth events
- Profile fetched asynchronously (detached) to prevent deadlocks
- Mock pattern: `jest.mock('../contexts/AuthContext')` in tests

**Auth methods:** signUp, signIn, signOut, signInWithGoogle, signInWithApple, resetPasswordForEmail, updatePassword, updateDisplayName, refreshProfile, deleteAccount

## Apple Sign-In Flow

1. Client calls `expo-apple-authentication` to get authorization code
2. Client sends code to `POST /auth/apple-token`
3. Backend exchanges code for Apple refresh token via Apple's token endpoint
4. Refresh token stored in `profiles.apple_refresh_token`
5. On account deletion: backend revokes the refresh token with Apple (best-effort)
6. Implements App Store Review Guideline 5.1.1(v)

## AI Consent Flow (Apple 5.1.1(i))

- `profiles.ai_data_consent_at` tracks consent timestamp
- `AIConsentModal` shown before first reel processing
- AuthContext exposes: `hasAIConsent`, `showAIConsentModal`, `hideAIConsentModal`, `grantAIConsent`
- `useProcessReel` checks consent before submitting

## 5 Reel Types

| Type | Description | Output |
|------|-------------|--------|
| `single-day` | One-day itinerary | Ordered stops in 1 day |
| `multi-day` | Multi-day itinerary | dayGroups with stops per day |
| `destination-guide` | Country/region overview | Locations saved as places |
| `city-guide` | City-specific guide | Locations saved as places |
| `recommendations` | Place recommendations | Saved places (trip_places), not itinerary |

Both `destination-guide` and `city-guide` route through the recommendations extraction pipeline and save as trip_places (not itineraries).

## 5-Tier Content Pipeline

In `process-reel.ts` / `ytdlp.service.ts` / `vision.service.ts`:

1. **Tier 1:** Manual subtitles available -> use directly (skip transcription)
2. **Tier 2:** Auto-generated subtitles -> use them + transcribe the audio (combine); if nobody speaks, the auto subs are the transcript
3. **Tier 3:** No subtitles -> audio transcription only (gpt-transcribe)
4. **Tier 4:** Music video (transcription returns < 15 words or nothing, no subs) -> vision pipeline: ffmpeg extracts frames (1/sec, max 30), Claude reads overlay text from frames
5. **Tier 5:** Carousel content (`contentType === 'carousel'`) -> use post description directly (no audio/video)

yt-dlp now also captures `description`, `title`, and `contentType` metadata, passed to classification + extraction as supplementary context.

Job result includes `subtitleTier` to indicate which path was taken.

## Reel Deduplication

If a reel URL was already processed successfully in another trip (links are compared without the `?igsh=...` part that changes on every share, see `backend/src/utils/reel-url.ts`):
- Backend copies existing transcript + reel_locations instead of re-downloading/re-processing
- Progress updates include `isReusing: true` flag
- Still creates trip_reels junction and increments user's monthly count
- Saves API costs (transcription + Claude)

## PendingItineraryContext

Frontend context that holds draft itinerary state between the processing/validation screen and the itinerary confirmation screen. Supports all 5 reel types. See `travel-reel/contexts/PendingItineraryContext.tsx` for the `PendingReelData` interface.

Methods: `setPendingReel`, `clearPending`, `updateDayStops`

## Country Bias in Geocoding

Trip destination creates a Google Places `locationBias` rectangle from country bounding boxes:
- 150+ countries in `backend/src/utils/country-coordinates.ts`
- Improves geocoding accuracy for ambiguous place names (e.g., "The Coffee Shop" in Italy vs USA)

## In-Memory Job Store

- Jobs stored in a Map with **24-hour TTL**
- Hourly cleanup of expired jobs
- Not persisted (server restart loses in-progress jobs, acceptable for MVP)
- Jobs track: status, progress (step + percent), result, error

## Auth Deep Links

- Password recovery: Supabase sends email with deep link -> `_layout.tsx` handles `PASSWORD_RECOVERY` event -> navigates to reset-password screen
- Email confirmation: Supabase sends email with deep link -> triggers `onAuthStateChange` SIGNED_IN event
- App scheme: `reelify://`

## Detour Suggestions

`useDetourSuggestions.ts` computes "on-the-way" places between consecutive itinerary stops:
- Uses haversine distance calculation
- **1.0 km max detour threshold**
- Returns top 5 suggestions
- Filters out places already in the itinerary
- Displayed via `DetourSuggestionsCard` component

## Route Optimization

Both frontend (`travel-reel/utils/routing.ts`) and backend (`backend/src/utils/routing.ts`) implement:
- `haversineDistance(a, b)` - great-circle distance
- `nearestNeighbor()` - greedy nearest-neighbor starting point
- `twoOpt()` - path improvement by uncrossing edges
- `optimizeRoute()` - combined pipeline
- `findOptimalInsertionIndex()` - best position to insert a new stop
