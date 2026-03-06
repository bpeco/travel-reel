# Testing Strategy

## Commands

```bash
# Frontend tests (from travel-reel/)
npx jest --no-cache                                    # Run all tests
npx jest __tests__/specific-test.test.ts --no-cache    # Run specific test

# Backend tests (from backend/)
npx jest                                               # Run all tests
npx jest tests/unit/specific.test.ts                   # Run specific test

# Python backend tests (from backend-python/)
pytest                                                 # Run all tests
pytest tests/unit/test_guardrails.py                   # Run specific test

# Type checking (from travel-reel/)
npx tsc --noEmit
```

## Coverage

| Layer | Test Files | Tests | Framework |
|-------|-----------|-------|-----------|
| Frontend | 44+ files | 388+ tests | Jest + React Testing Library |
| Node Backend | ~12 files | 49+ tests | Jest |
| Python Backend | ~6 files | 103+ tests | pytest |

## What's Tested

### Frontend
- Auth flow (signup, login, logout, forgot password, password reset)
- Trip CRUD operations (create, update, delete, list)
- Itinerary creation (single-day, multi-day)
- Itinerary edit mode (drag-drop, reordering, add/remove stops)
- URL validation (TikTok, Instagram patterns)
- Routing algorithm (nearest-neighbor, 2-opt, haversine)
- Chat integration (send message, pending actions, confirm)
- Component rendering (TripCard, StopCard, ItineraryCard, etc.)
- Maps integration (ItineraryMapView, TripMapView)
- Processing flow (job polling, progress, location validation)
- Category mapping (Google Place types)
- Detour suggestions (haversine distance, filtering)
- Share handler (URL extraction, validation)

### Node Backend
- Service unit tests (classification, extraction, places, itinerary, whisper, vision, ytdlp)
- Route integration tests (process-reel, itineraries, places)
- Utility tests (routing algorithm, retry logic, categories)

### Python Backend
- Guardrails (prompt injection detection, topic boundary)
- Session management (TTL, summarization)
- Rate limiter (sliding window)
- Tool tests (get_user_trips, add_stop, etc.)
- Chat endpoint integration

## Test Setup

- Frontend setup file: `travel-reel/__tests__/setup.ts` (contains all mocks)
- Mock auth: `jest.mock('../contexts/AuthContext')` in component tests
- No eslint config -- use `tsc --noEmit` for type checking only

## Known Test Issues

- Pre-existing TS errors: `setTimeout` type in `SearchLocationModal.tsx` and `DestinationInput.tsx` (unrelated to test failures)
- These are `NodeJS.Timeout` vs `number` type mismatches, not blocking
