# Reelify MVP Product Memory

## Core Product Understanding

**What Reelify Does:**
Converts TikTok/Instagram travel reels (video) into geo-optimized day itineraries. Core flow: URL → video download → transcription → location extraction → geocoding → route optimization → editable timeline.

**Built vs Planned:**
- ✅ Full core flow (Phases 1-8 complete)
- ✅ Scout AI agent (LangGraph, 6 tools, chat-based itinerary assistant)
- ✅ Edit mode (drag-and-drop reordering, add/remove stops)
- ✅ Share to TravelReel (native share sheet integration)
- ✅ Auth (email + Google OAuth)
- ✅ Trip CRUD with cover images, dates, destinations
- ⚠️ Batch 2 features in progress (Google OAuth icon refactor, floating action bar pending)
- ❌ Analytics, CI/CD, onboarding, settings screen

**User Value Prop:**
Takes the friction out of planning a day trip from a travel reel. User pastes URL, app extracts all places mentioned, optimizes the route, gives you a walkable map. Reduces "I saw this cool reel but now I have to manually search 12 places on Google Maps" to one-tap.

## Current MVP Gaps

**Pre-Friends & Family Blockers:**
- No onboarding flow → new users don't know what to do
- No usage limit UI → users hit 10 reels/month silently
- Scout AI half-baked for new users → requires trip/itinerary context to be useful
- Empty state UX incomplete → no guidance on first launch
- Reel format constraints → only works well with "1 day in X" format; fails on multi-day or city recommendation reels

**Known Format Limitations:**
- Works: "1 day in Paris", "24 hours in Tokyo" (explicit temporal structure)
- Breaks: "Best 5 cities in Europe", "2-3 days in Barcelona" (no clear day boundary or ambiguous temporal structure)
- Root cause: Whisper transcribes audio → GPT extracts locations → no concept of "days" or temporal clustering

## User Ideas for MVP Expansion (from informal testing)

1. **Instagram Saved Reels Integration** — Let user grant Instagram access, select saved reels directly (no URL pasting)
2. **Multi-Reel Pattern Detection** — If user saves multiple reels about same destination, analyze patterns and suggest N itineraries based on repeated themes
3. **Multi-Day Reel Support** — Handle reels like "3 days in Barcelona" → extract temporal cues → generate 3 separate itineraries
4. **City/Town Recommendation Reels** — Reels that list "top 5 cities to visit" → generate itineraries for each city (currently fails because no location extraction per city, just list of city names)

## Assumptions to Test (Friends & Family Phase)

**Core Assumptions:**
1. Users want to go from "saw a reel" → "have a plan" in <2 min
2. Users trust AI-extracted locations enough to use them
3. Route optimization matters (vs just showing locations in video order)
4. Users will paste URLs manually (vs needing native share or saved reel access)
5. 10 reels/month is enough for free tier validation

**Unvalidated Hypotheses:**
- Do users actually walk the itinerary, or just browse and forget?
- Do users care about multi-day trip planning, or is single-day sufficient?
- Is Scout AI useful pre-trip, or only during trip?
- Do users want to share itineraries with friends?

## Key Product Constraints

**Technical:**
- yt-dlp fragility (TikTok/Instagram change detection frequently)
- Whisper transcription quality (background music, accents, non-English)
- GPT-4o-mini location extraction accuracy (fuzzy place names, ambiguous context)
- Google Places bias (requires destination country for accurate geocoding)
- Route optimization assumes walking (no transit, no time of day awareness)

**Business:**
- API cost target: <$10/100 reels (Whisper ~$0.006/min, GPT ~$0.002/reel, Places ~$0.034/lookup)
- Free tier: 10 reels/month (usage counter exists, no UI enforcement)

**UX:**
- External Google Maps only (no embedded maps → Expo Go compatibility)
- Blocking reel processing (user waits on screen vs background job)
- No offline support
- No multi-day itinerary optimization (user creates N itineraries manually)

## Learning Phase Status

**Current Phase:** Pre-Friends & Family (MVP complete but not launch-ready)

**Next Signals to Watch For:**
- Do users finish the first reel → itinerary flow?
- Do users return to edit/view itineraries after creation?
- Do users create multiple itineraries per trip?
- Do users hit the 10 reel limit?
- Do users share itineraries (screenshot, external share)?

## Feature Classification Framework (for this product)

**Core (must exist for value prop to work):**
- Reel URL → transcript → locations → itinerary
- Location validation (confirm/edit/remove)
- Route optimization
- Itinerary view (timeline, ordered stops)

**Supporting (makes core value clearer/easier):**
- Trip management (organize itineraries by destination)
- Edit mode (reorder, add, remove stops post-creation)
- Scout AI (conversational help, but not required for core value)
- Cover images, dates, destination metadata

**Experimental (worth testing, but not core):**
- Multi-reel pattern detection
- Instagram saved reels integration
- Multi-day reel parsing

**Distraction-Later (valid ideas, wrong phase):**
- Social features (sharing, following)
- Offline support
- Duration estimates
- Premium features
