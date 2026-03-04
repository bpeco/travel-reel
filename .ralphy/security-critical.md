# Security Audit — Phase 1: CRITICAL

These are the highest-priority security fixes. They address full authentication bypass and IDOR vulnerabilities that allow unauthenticated or impersonated access to the entire API.

---

- [x] TIMESTAMP — Task 1: Add auth middleware to all unprotected Node backend routes (C1)

**Subagent:** backend-developer

**Problem:** 19 out of 22 backend routes have NO auth middleware. Only `/chat` and `/health` are handled — every other endpoint (process-reel, itineraries, locations, places, job) can be called without a token.

**What to do:**

1. In `backend/src/routes/process-reel.ts`: Add `{ preHandler: authMiddleware }` to the `app.post('/process-reel', ...)` route registration. Import `authMiddleware` from `../middleware/auth`.

2. In `backend/src/routes/itineraries.ts`: Add `{ preHandler: authMiddleware }` to ALL route registrations (POST /itineraries, POST /itineraries/confirm, GET /itineraries, GET /itineraries/:id, PATCH /itineraries/:id, POST /itineraries/:id/stops, DELETE /itineraries/:id/stops/:stopId, PATCH /itineraries/:id/stops/reorder, PATCH /itineraries/:id/stops/:stopId/move, POST /itineraries/:id/days, DELETE /itineraries/:id/days/:dayId, PATCH /itineraries/:id/days/:dayId, PATCH /itineraries/:id/days/reorder). Import `authMiddleware`.

3. In `backend/src/routes/locations.ts`: Add `{ preHandler: authMiddleware }` to the POST route. Import `authMiddleware`.

4. In `backend/src/routes/places.ts`: Add `{ preHandler: authMiddleware }` to ALL 3 routes (POST, GET, DELETE). Import `authMiddleware`.

5. In `backend/src/routes/job.ts`: Add `{ preHandler: authMiddleware }` to the GET /job/:id route. Import `authMiddleware`.

6. Do NOT add auth to `GET /health` (it must stay public).

**Files to modify:**
- `backend/src/routes/process-reel.ts`
- `backend/src/routes/itineraries.ts`
- `backend/src/routes/locations.ts`
- `backend/src/routes/places.ts`
- `backend/src/routes/job.ts`

**Tests:** Run `cd backend && npx jest` — update mocks in test files if they fail due to missing auth. In test mocks, ensure `authMiddleware` is mocked to set `request.userId`.

---

- [x] TIMESTAMP — Task 2: Replace client-supplied userId with JWT-derived userId on all Node routes (C2)

**Subagent:** backend-developer

**Problem:** Every endpoint reads `userId` from `request.body.userId` or `request.query.userId` — a client-supplied value. Even with auth middleware, any authenticated user can impersonate another by sending a different userId. The auth middleware already sets `(request as any).userId` from the JWT, but routes ignore it.

**What to do:**

1. In `backend/src/middleware/auth.ts`: Add a proper Fastify request type extension instead of using `(request as any).userId`. Add a declaration:
   ```typescript
   declare module 'fastify' {
     interface FastifyRequest {
       userId: string;
     }
   }
   ```
   Then change line 35 from `(request as any).userId = data.user.id;` to `request.userId = data.user.id;`.

2. In `backend/src/routes/process-reel.ts`:
   - Remove destructuring of `userId` from `parseResult.data` on the line `const { url, tripId, userId } = parseResult.data;` — change to `const { url, tripId } = parseResult.data;`
   - Add `const userId = request.userId;` right after (this comes from JWT via auth middleware)
   - Remove `(request as any).userId` pattern if used anywhere else in the file

3. In `backend/src/routes/itineraries.ts`:
   - For every route handler, replace `userId` from parsed body/query with `request.userId`
   - Remove `userId` from all inline Zod schemas defined in this file (e.g., `CreateItinerarySchema`, the reorder schema, etc.)
   - Pass `request.userId` to service functions instead of the body-supplied userId

4. In `backend/src/routes/locations.ts`:
   - Replace `userId` from body/query with `request.userId`

5. In `backend/src/routes/places.ts`:
   - Remove `userId` from `BulkSavePlacesSchema`, `ListPlacesQuerySchema`, `DeletePlaceQuerySchema`
   - Use `request.userId` instead in all 3 route handlers

6. In `backend/src/routes/job.ts`:
   - If userId is used, replace with `request.userId`

7. In `backend/src/routes/chat.ts`:
   - Replace `(request as any).userId` with `request.userId` (2 occurrences)

8. In `backend/src/types/api.types.ts`:
   - Remove `userId` field from `ProcessReelRequestSchema` and any other shared Zod schemas that include it

9. In `travel-reel/services/api.ts`:
   - Stop sending `userId` in request bodies and query parameters for ALL endpoints
   - The JWT token in the Authorization header already identifies the user
   - Remove `userId` from: processReel body, itinerary create/confirm body, places body/query, locations body, stop/day operations body/query
   - Keep `tripId`, `reelId`, and other non-auth params

**Files to modify:**
- `backend/src/middleware/auth.ts`
- `backend/src/routes/process-reel.ts`
- `backend/src/routes/itineraries.ts`
- `backend/src/routes/locations.ts`
- `backend/src/routes/places.ts`
- `backend/src/routes/job.ts`
- `backend/src/routes/chat.ts`
- `backend/src/types/api.types.ts`
- `travel-reel/services/api.ts`

**Tests:** Run `cd backend && npx jest` — update test request bodies to remove userId, update mocks to provide `request.userId`. Run `cd travel-reel && npx tsc --noEmit` to confirm frontend compiles.

---

- [x] TIMESTAMP — Task 3: Secure Python service internal-only access (C3)

**Subagent:** backend-developer

**Problem:** The Python Scout AI service is publicly accessible on Railway. It trusts the `X-User-Id` header unconditionally — anyone can set this header and bypass all authentication. The service should only accept requests from the Node.js proxy.

**What to do:**

1. In `backend-python/app/config.py`: Add `INTERNAL_API_SECRET: str` to the `Settings` class.

2. In `backend-python/app/middleware/auth.py`: Modify `get_current_user_id` — when `x-user-id` header is present, ALSO require `x-internal-secret` header that matches `settings.INTERNAL_API_SECRET`. If the secret doesn't match, fall through to JWT verification (don't just trust x-user-id). Something like:
   ```python
   internal_user_id = request.headers.get("x-user-id")
   internal_secret = request.headers.get("x-internal-secret")
   if internal_user_id and internal_secret == settings.INTERNAL_API_SECRET:
       return internal_user_id
   ```

3. In `backend/src/config/env.ts`: Add `INTERNAL_API_SECRET: z.string().min(1)` to the Zod env schema.

4. In `backend/src/routes/chat.ts`: Add `X-Internal-Secret` header to the proxy fetch call:
   ```typescript
   'X-Internal-Secret': getEnv().INTERNAL_API_SECRET,
   ```
   Import `getEnv` from `../config/env`.

**Files to modify:**
- `backend-python/app/config.py`
- `backend-python/app/middleware/auth.py`
- `backend/src/config/env.ts`
- `backend/src/routes/chat.ts`

**Post-implementation:** User must manually add `INTERNAL_API_SECRET` env var (same value) to both Railway services (reelify-backend and reelify-scout) in both staging and production environments.

**Tests:** Run `cd backend-python && pytest` and `cd backend && npx jest`. Add a test case verifying that X-User-Id without X-Internal-Secret falls through to JWT auth.

---

- [x] TIMESTAMP — Task 4: Disable CORS on both backends (C4 + H2)

**Subagent:** backend-developer

**Problem:** The Node backend uses `origin: true` (reflects any requesting origin) and the Python backend uses `allow_origins=["*"]` with `allow_credentials=True`. This is a mobile-only app with no browser clients — CORS should be disabled entirely.

**What to do:**

1. In `backend/src/app.ts`: Change CORS origin from `true` to `false`:
   ```typescript
   await app.register(cors, {
     origin: false,
   });
   ```

2. In `backend-python/app/main.py`: Remove the entire `CORSMiddleware` block (lines 11-17). Remove the `from fastapi.middleware.cors import CORSMiddleware` import.

**Files to modify:**
- `backend/src/app.ts`
- `backend-python/app/main.py`

**Tests:** Run `cd backend && npx jest` and `cd backend-python && pytest`.
