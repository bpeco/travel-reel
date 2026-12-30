# API Endpoints

All endpoints require `Authorization: Bearer <supabase_access_token>` header unless noted.
Backend validates JWT via Supabase auth middleware.

## Reel Processing

**POST /process-reel** -- Start reel processing job
```
Request:  { url: string; tripId: string; userId: string }
Response: 202 { jobId: string }
Errors:   400 (invalid URL), 401, 403, 409 (duplicate), 422 (not travel), 429 (rate limit)
```
- Validates URL (TikTok/Instagram regex), trip ownership, monthly limit (10/month free), uniqueness
- Deduplication: if URL already processed elsewhere, reuses transcript + extractions (isReusing flag)
- 5-tier content pipeline: manual subs > auto subs > audio transcription > vision extraction > carousel description

**GET /job/:id** -- Poll processing status
```
Response: {
  status: 'processing' | 'completed' | 'failed';
  progress?: { step: string; percent: number; isReusing?: boolean };
  result?: { reelId, transcript, isTravelReel, locations?, reelType, subtitleTier };
  error?: string;
}
```

## Locations

**POST /reels/:reelId/locations** -- Add custom location to reel
```
Request:  { name: string; tripId: string; userId: string }
Response: { location: { rawText, resolvedLocation } }
```

## Itineraries

**POST /itineraries** -- Create optimized itinerary from confirmed extractions
```
Request:  { reelId, tripId, userId }
Response: 201 { itinerary }
```

**POST /itineraries/confirm** -- Create itinerary with explicit stop list + days
```
Request:  { tripId, reelId, userId, name, days: [{ dayNumber, name?, plannedDate?, stops: [{ locationId, orderIndex }] }] }
Response: 201 { itinerary }
```

**GET /itineraries?tripId=&userId=&includeStops=** -- List itineraries for a trip

**GET /itineraries/:id?userId=** -- Get single itinerary with days, stops, locations, distances

**PATCH /itineraries/:id** -- Update itinerary name
```
Request:  { userId, name }
```

## Stops

**POST /itineraries/:id/stops** -- Add stop to a day
```
Request:  { userId, dayId, placeId, name, lat, lng, category, city?, country? }
Response: 201 { stop }
```

**DELETE /itineraries/:id/stops/:stopId?userId=** -- Remove stop (soft-delete + re-index)

**PATCH /itineraries/:id/stops/reorder** -- Reorder stops within a day
```
Request:  { userId, dayId, stopIds: string[] }
```

**PATCH /itineraries/:id/stops/:stopId/move** -- Move stop between days
```
Request:  { userId, targetDayId, targetOrderIndex }
```

## Days

**POST /itineraries/:id/days** -- Add day to itinerary
```
Request:  { userId, name?, plannedDate? }
Response: 201 { day }
```

**DELETE /itineraries/:id/days/:dayId?userId=** -- Remove day (soft-delete)

**PATCH /itineraries/:id/days/:dayId** -- Update day name/date
```
Request:  { userId, name?, plannedDate? }
```

**PATCH /itineraries/:id/days/reorder** -- Reorder days
```
Request:  { userId, dayIds: string[] }
```

## Trip Places

**POST /trip-places** -- Bulk save places to trip
```
Request:  { tripId, userId, places: [{ locationId, reelId?, category, creatorTip?, source? }] }
```

**GET /trip-places?tripId=&userId=&category=** -- List places (optional category filter)

**DELETE /trip-places/:id?userId=&tripId=** -- Soft-delete place

## Place Photos

**GET /photos/places/:placeId/photos/:photoId?s=** -- Redirect to a Google place photo (no auth required)
- `photo_url` values returned by the API point here, so Google's key is never in a link
- `s` is a signature made by the server (`backend/src/utils/photo-link.ts`); without it the answer is 404

## Account Management

**POST /auth/apple-token** -- Exchange Apple authorization code for refresh token
```
Request:  { authorizationCode: string }
Response: { success: true }
```
- Fire-and-forget: failure doesn't block sign-in
- Stores refresh token in profiles.apple_refresh_token

**DELETE /account** -- Permanently delete account
- Revokes Apple refresh token (best-effort)
- Deletes trip cover images from storage
- Deletes Supabase auth user (cascades all data via FK)

## Scout AI Chat

**POST /chat** -- Scout AI (proxied from Node.js to Python service)
```
Request:  { message, sessionId?, tripContext?: { tripId }, confirmActions?: { confirmed: bool, actions: PendingAction[] } }
Response: { response, sessionId, pendingActions?: PendingAction[] }
```
- Node.js backend proxies to Python service, passing Authorization header + X-User-Id
- Rate limited: 20 msgs/min per user
- Batch confirmations: multiple actions confirmed/cancelled at once

## Health

**GET /health** -- Health check (no auth required)

## HTTP Status Codes

| Code | Meaning |
|------|---------|
| 400 | Validation failed |
| 401 | Unauthorized (missing/invalid token) |
| 403 | Access denied |
| 404 | Not found |
| 409 | Duplicate (reel already processed in this trip) |
| 422 | Not a travel reel |
| 429 | Rate limit exceeded |
| 500 | Internal error |
