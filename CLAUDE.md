# Reelify

## Role

You are Claude Code building **Reelify**, a published iOS + Android mobile app that converts TikTok/Instagram travel reels into optimized itineraries and saved places. An AI travel assistant (Scout) helps manage trips via chat.

## Core Flow

1. User pastes reel URL or shares via share sheet
2. Backend downloads video (yt-dlp), transcribes (5-tier pipeline: manual subs > auto subs > Whisper > vision extraction > carousel description)
3. Classifies reel type, extracts locations (gpt-4.1-mini), geocodes (Google Places with country bias)
4. User validates locations, saves as itinerary or places
5. Route optimized with nearest-neighbor + 2-opt algorithm
6. Scout AI agent (LangGraph, 9 tools) manages trips/itineraries via chat with batch confirmations

## Critical Rules

- **IMPORTANT: TypeScript strict mode** - No `any` types unless absolutely necessary
- **IMPORTANT: RLS first** - Implement RLS policies before building UI features
- **Soft deletes** - Use `deleted_at` column for trips/reels/itineraries/stops
- **Zod validation** - All backend request/response schemas use Zod
- **Error handling** - All API calls must have try/catch with user-friendly messages
- **Security** - Never expose API keys in frontend; JWT auth on all protected endpoints
- **No direct DB queries from frontend** - Always use Supabase client or backend API
- **API cost target** - <$10/100 reels
- **Cache aggressively** - Google Places results cached 60 days

## Commands

```bash
# Frontend tests (from travel-reel/)
npx jest --no-cache
npx jest __tests__/specific-test.test.ts --no-cache

# Backend tests (from backend/)
npx jest

# Python backend tests (from backend-python/)
pytest

# Type checking (from travel-reel/)
npx tsc --noEmit
```

## Key Decisions

- **5 reel types:** single-day, multi-day, destination-guide, city-guide, recommendations
- **5-tier content pipeline:** manual subs > auto subs > Whisper > vision (gpt-4.1-mini) > carousel description
- **8 categories:** gastronomy, landmarks, culture, activities, shopping, nightlife, nature, destination
- **Scout AI:** 9 tools, batch pendingActions, hybrid guardrails (regex + LLM), 30-min sessions
- **Reel deduplication:** If URL already processed, reuse transcript + extractions
- **Free tier:** 10 reels/month, unlimited trips and locations

## Known Issues

- Pre-existing TS errors: `setTimeout` type in `SearchLocationModal.tsx` and `DestinationInput.tsx` (unrelated)
- No eslint config - use `tsc --noEmit` for type checking
