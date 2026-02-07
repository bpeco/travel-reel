# PRD: Features Batch 2 - Auth Polish, Trip Detail & Itinerary Refactor

## Overview

This batch addresses auth gaps and major UI refactors to match the Lovable reference project (https://github.com/bpeco/reel-routes/) quality. Each feature specifies which subagent to use for implementation.

**Available subagents:** `architecture-planner`, `database-engineer`, `backend-developer`, `frontend-dev`, `data-consistency-guardian`, `integration-validator`

---

## Feature 1: Fix Auth Login Loop Bug

**Subagent:** `frontend-dev`
**Priority:** HIGHEST (bug fix)

### Problem
After login on Expo Go (physical device), app stays on loading spinner. Only works after terminal reload (`r`). Logout + re-login triggers the same loop.

### Root Cause
Race condition in `AuthContext.tsx`. `signIn()` (line 136) sets `loading: true`, then both the direct `setState` (line 147) AND `onAuthStateChange` (line 81) try to set `loading: false` and update user/session. These concurrent writes create an inconsistent state where the `AuthGuard` in `_layout.tsx` keeps showing the spinner.

### Solution
1. Remove `setState({ loading: true })` from `signIn`, `signUp`, `signOut`, `signInWithGoogle` - don't use `loading` for auth guard gating
2. Let `onAuthStateChange` be the **single source of truth** for auth state changes
3. Add a separate `actionLoading` state for button spinners in login/signup forms (returned separately from the hook, not gating navigation)
4. In `_layout.tsx` AuthGuard: show spinner only when `!initialized`, never based on `loading`

### Files to modify
- `travel-reel/contexts/AuthContext.tsx` - Fix race condition, separate action loading from auth state
- `travel-reel/app/_layout.tsx` - Fix AuthGuard loading condition (only gate on `!initialized`)
- `travel-reel/app/(auth)/login.tsx` - Use `actionLoading` for button state
- `travel-reel/app/(auth)/signup.tsx` - Same

### Tests
- `travel-reel/__tests__/auth-login-loop.test.ts` - Regression: mock signIn + onAuthStateChange, verify no stuck spinner after login/logout/login cycle

### Verification
Login -> Logout -> Login again. No infinite spinner on Expo Go physical device.

---

## Feature 2: Google OAuth Icon Refactor

**Subagent:** `frontend-dev`
**Priority:** LOW (cosmetic)

### Change
Replace full-width "Continue with Google" button with a small centered circular icon button (only Google logo). Same OAuth logic, visual-only change.

### Reference
Lovable project shows Google + Apple as small icon buttons side by side. We only show Google, centered below the "or continue with" divider.

### Implementation
- Create a ~48x48 circular button with Google "G" logo centered inside
- `c.card` background, `c.border` border, `shadows.sm`
- Centered below the "or continue with" divider
- Same `onPress` handler (calls `signInWithGoogle()`)

### Files to modify
- `travel-reel/app/(auth)/login.tsx` - Replace Google button with circular icon
- `travel-reel/app/(auth)/signup.tsx` - Same change

### Files to create
- `travel-reel/assets/google-icon.png` - Google "G" logo (or use SVG inline)
- `travel-reel/components/common/GoogleIconButton.tsx` - Reusable circular button with Google logo

### Verification
Visual check: Google icon button centered on both login + signup screens. OAuth flow still works.

---

## Feature 3: Forgot Password Flow

**Subagent:** `frontend-dev` (primary), then `integration-validator`
**Priority:** MEDIUM

### Flow
Login > "Forgot Password?" link > Enter email screen > Supabase sends reset email > Deep link back to app > New Password screen (new password + confirm + save) > Success

### Implementation

**1. Login screen change:**
- Add "Forgot Password?" touchable text link between password field and "Sign In" button
- Navigates to `/(auth)/forgot-password`

**2. Forgot Password screen (`travel-reel/app/(auth)/forgot-password.tsx`):**
- Email input field
- "Send Reset Link" button
- Calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: '<app-deep-link-scheme>://reset-password' })`
- On success: show confirmation message "Check your email for the reset link"
- Back button to return to login

**3. Reset Password screen (`travel-reel/app/(auth)/reset-password.tsx`):**
- New password field + confirm password field
- Password validation (8+ chars, must match)
- "Save Password" button
- Calls `supabase.auth.updateUser({ password: newPassword })`
- On success: navigate to home (user is now logged in)

**4. Deep link handling (`travel-reel/app/_layout.tsx`):**
- Handle deep link for password recovery
- Detect `type=recovery` event in `onAuthStateChange`
- Navigate to reset-password screen when recovery event detected

**5. Auth context (`travel-reel/contexts/AuthContext.tsx`):**
- Add `resetPasswordForEmail(email: string)` method
- Handle `PASSWORD_RECOVERY` event in `onAuthStateChange` callback

### UI Style
Follow current app design tokens (colors, spacing, typography from `travel-reel/constants/`). NOT Lovable style.

### Files to create
- `travel-reel/app/(auth)/forgot-password.tsx`
- `travel-reel/app/(auth)/reset-password.tsx`

### Files to modify
- `travel-reel/app/(auth)/login.tsx` - Add "Forgot Password?" link
- `travel-reel/contexts/AuthContext.tsx` - Add `resetPasswordForEmail`, handle PASSWORD_RECOVERY event
- `travel-reel/app/_layout.tsx` - Handle deep link for recovery, register new screens

### Manual User Steps (Supabase)
- Add app deep link scheme to Supabase Dashboard > Authentication > URL Configuration > Redirect URLs
- The redirect URL scheme depends on Expo dev vs production (e.g., `exp://` for dev, `travelreel://` for production)

### Tests
- `travel-reel/__tests__/forgot-password.test.tsx` - Mock `resetPasswordForEmail`, verify email sent. Mock `updateUser`, verify password update.

### Verification
Full flow: Forgot password -> email arrives -> deep link opens app -> set new password -> login with new password works.

---

## Feature 4: Trip Detail Screen Refactor

### 4.0: Database Migration - Add `planned_date` to itineraries

**Subagent:** `database-engineer`

**Migration SQL:**
```sql
ALTER TABLE itineraries ADD COLUMN planned_date DATE NULL;
```

**Post-migration:** Run `data-consistency-guardian` to regenerate/update types.

---

### 4.1: Backend - Extend Itinerary APIs

**Subagent:** `backend-developer`
**Dependencies:** 4.0

**Changes to `backend/src/services/itinerary.service.ts`:**

1. **`getItinerariesForTrip()`** (line 304): Currently selects `id, name, status, created_at, reel_id`. Extend to:
   - Also select `planned_date`
   - For each itinerary, query `stops` JOIN `locations` to get unique categories array
   - Return shape: `{ id, name, status, createdAt, reelId, plannedDate, categories: string[] }`

2. **`getItinerary()`** (line 197): Add `planned_date` to select and response.

3. **New function `updateItineraryPlannedDate(itineraryId, userId, plannedDate)`:**
   - Validate ownership via trip chain (same pattern as `validateItineraryOwnership`)
   - Update `planned_date` column
   - Return updated summary

4. **New route `PATCH /itineraries/:id`** in `backend/src/routes/itineraries.ts`:
   - Body: `{ plannedDate: string | null, userId: string }`
   - Calls `updateItineraryPlannedDate`

**Files to modify:**
- `backend/src/services/itinerary.service.ts` - Extend queries, add `updateItineraryPlannedDate`
- `backend/src/routes/itineraries.ts` - Add PATCH route

---

### 4.2: Type Updates

**Subagent:** `data-consistency-guardian`
**Dependencies:** 4.0, 4.1

**Files to modify:**
- `travel-reel/types/database.types.ts` - Add `planned_date: string | null` to itineraries Row/Insert/Update types
- `travel-reel/types/api.types.ts`:
  - `ItinerarySummary` -> add `plannedDate: string | null` + `categories: string[]`
  - `ItineraryResponse` -> add `plannedDate: string | null`
- `travel-reel/services/api.ts` - Add `updateItineraryDate(itineraryId, userId, date)` method

---

### 4.3: Trip Detail Screen UI

**Subagent:** `frontend-dev`
**Dependencies:** 4.1, 4.2

**New component: `ItineraryCard`**
- File: `travel-reel/components/features/ItineraryCard.tsx`
- Props: `itinerary` (with `plannedDate`, `categories`), `onPress`, `onDateTap`, `index`
- Shows: name (bold), planned date formatted or "Not scheduled yet" (muted text), row of `CategoryBadge` pills (unique categories from stops)
- Glass card style (`c.card` bg, `shadows.sm`, `borderRadius.xl`)
- Spring staggered animation (delay = `index * 0.1`)
- Tapping date area triggers `onDateTap` (opens date picker)

**New component: `DatePickerModal`**
- File: `travel-reel/components/features/DatePickerModal.tsx`
- Reusable modal with `@react-native-community/datetimepicker` + Skip/Confirm buttons
- Props: `visible`, `onConfirm(date)`, `onSkip`, `initialDate?`, `title?`
- Used in both trip detail (edit date) and confirmation flow (set initial date)

**Modify: `travel-reel/app/trip/[id].tsx`**
- Replace current simple itinerary list items with `ItineraryCard` components
- Add date picker modal state: on date tap -> show `DatePickerModal` -> call `api.updateItineraryDate()` -> refresh list
- Keep existing hero header and tab toggle (Itineraries/Map)
- Map tab: keep placeholder "Feature coming soon"

**Reuse existing:**
- `CategoryBadge` from `travel-reel/components/features/CategoryBadge.tsx`
- Design tokens from `travel-reel/constants/`

**NPM dependency to install:** `@react-native-community/datetimepicker`
```bash
npx expo install @react-native-community/datetimepicker
```

---

### 4.4: Date Picker at Itinerary Confirmation

**Subagent:** `frontend-dev`
**Dependencies:** 4.3 (DatePickerModal component)

**Modify: `travel-reel/app/locations.tsx`**
- After `confirmAll` succeeds and itinerary is created (returns itineraryId): instead of immediately navigating, show `DatePickerModal`
- Title: "When are you planning this?"
- If date selected -> `api.updateItineraryDate(itineraryId, userId, date)` -> navigate to itinerary
- If skipped -> navigate immediately to itinerary

---

## Feature 5: Itinerary Detail Screen Refactor

### 5.1: Stats Cards Component

**Subagent:** `frontend-dev`
**Dependencies:** None (can parallel with Feature 4)

**New component: `travel-reel/components/features/StatsCards.tsx`**
- Row of 3 equal-width cards (`flex: 1`, `gap: spacing[3]`)
- Card 1: stops count number (large, bold) + "Stops" label (small, muted)
- Card 2: gastronomia count + "Food" label
- Card 3: "?" (large) + "Coming Soon" label
- Glass card style: `c.card` bg, `borderRadius.xl`, `shadows.sm`, center aligned
- Props: `totalStops: number`, `foodStops: number`

---

### 5.2: StopCard View Mode Refactor

**Subagent:** `frontend-dev`
**Dependencies:** None

**Modify: `travel-reel/components/features/StopCard.tsx`**
- Add `showDistance` prop (default `false`): when false, hides the distance indicator (lines 83-91)
- Change number badge from flat `c.primary` background to sunset gradient (use `expo-linear-gradient` - already in dependencies)
- Keep existing optional checkbox behavior (`onToggle` prop present = show checkbox, absent = no checkbox)

---

### 5.3: Edit Mode Implementation

**Subagent:** `backend-developer` (endpoints first), then `frontend-dev` (UI)
**Dependencies:** 5.2

#### Backend: Stop CRUD Endpoints

**New endpoints in `backend/src/routes/itineraries.ts`:**

1. **`POST /itineraries/:id/stops`** - Add a stop
   - Body: `{ placeId: string, position?: number, userId: string }`
   - Logic: Geocode via Google Places if not cached (reuse `places.service.ts`), upsert into `locations` table, insert stop at `position` (shift existing `order_index` values up), default position = end
   - Returns: new stop with location data

2. **`DELETE /itineraries/:id/stops/:stopId`** - Remove a stop
   - Body: `{ userId: string }`
   - Logic: Soft delete (`deleted_at = now()`), reindex remaining stops' `order_index` to be sequential
   - Returns: success

3. **`PATCH /itineraries/:id/stops/reorder`** - Reorder stops
   - Body: `{ stopIds: string[], userId: string }` (ordered array of stop IDs representing new order)
   - Logic: Update `order_index` for each stop to match its position in the array
   - Returns: success

**Files to modify (backend):**
- `backend/src/routes/itineraries.ts` - Add 3 new routes
- `backend/src/services/itinerary.service.ts` - Add `addStop()`, `removeStop()`, `reorderStops()` functions

#### Frontend: Edit Mode UI

**NPM dependency to install:**
```bash
npx expo install react-native-draggable-flatlist
```

**Modify: `travel-reel/app/itinerary/[id].tsx`** - Major refactor:
- Add `editMode` boolean state, toggled by Edit button in header
- **View mode:** `FlatList` with `StopCard` (no `onToggle`, `showDistance=false`)
- **Edit mode:** `DraggableFlatList` from `react-native-draggable-flatlist` with:
  - Each item: `StopCard` + red X delete button overlay
  - Drag handle on each item
  - "Add Stop" button at bottom (opens existing `SearchLocationModal` from `travel-reel/components/features/SearchLocationModal.tsx`)
  - Footer: "Save" + "Cancel" buttons
- On Save: call backend endpoints for adds/removes/reorder as needed, then re-fetch itinerary and exit edit mode
- On Cancel: discard local changes, exit edit mode

**Modify: `travel-reel/hooks/useItinerary.ts`** - Add edit operations:
- `addStop(itineraryId: string, placeId: string, position?: number)`
- `removeStop(itineraryId: string, stopId: string)`
- `reorderStops(itineraryId: string, stopIds: string[])`

**Modify: `travel-reel/services/api.ts`** - Add API methods for 3 new endpoints

---

### 5.4: Floating Action Bar

**Subagent:** `frontend-dev`
**Dependencies:** 5.2

**New component: `travel-reel/components/features/FloatingActionBar.tsx`**
- Sticky at bottom of screen, centered
- Glass rounded-full pill (`borderRadius: 28`, `c.card` bg, `shadows.lg`)
- Spring animation entrance from bottom (translateY: 40 -> 0, opacity: 0 -> 1)
- Two sections separated by a vertical divider line (`c.border`, 1px wide, ~32px tall)
- **Left: "Maps" button**
  - `Navigation` icon from lucide + "Maps" label
  - Sunset gradient background (use `expo-linear-gradient`)
  - White text, `borderRadius: 24`
  - `onPress`: calls `handleOpenInGoogleMaps()` (reuse existing logic from current itinerary screen lines 72-108)
- **Right: "Scout AI" button**
  - `MessageCircle` icon from lucide + "Scout AI" label
  - Transparent/ghost style, `c.foreground` text
  - `onPress`: navigate to `/(tabs)/chat` with params `{ tripId, tripName, itineraryId, itineraryName }`
- Safe area aware (bottom inset padding)
- Only visible in view mode (hidden in edit mode)

**Modify: `travel-reel/app/(tabs)/chat.tsx`**
- Accept navigation params via `useLocalSearchParams` (or global state / route params)
- On mount with params: call `setTripContext({ tripId, tripName, itineraryId, itineraryName })`
- `useChat` hook already has `setTripContext` method (line 13 in `travel-reel/hooks/useChat.ts`)

**Modify: `travel-reel/app/itinerary/[id].tsx`**
- Replace current footer (lines 241-276: "View on Google Maps" + "Confirm" buttons) with `FloatingActionBar` in view mode
- In edit mode: show Save/Cancel buttons instead of floating bar

---

### 5.5: Full Assembly

**Subagent:** `frontend-dev`
**Dependencies:** 5.1, 5.2, 5.3, 5.4

**Final `travel-reel/app/itinerary/[id].tsx` structure:**
1. Custom header: itinerary name + Edit button (top right, pencil icon)
2. `StatsCards` row (stops count, food count, "?")
3. Stop list:
   - View mode: `FlatList` with `StopCard` (no checkbox, no distance, gradient number badge)
   - Edit mode: `DraggableFlatList` with delete buttons + "Add Stop" button + Save/Cancel footer
4. `FloatingActionBar` (view mode only): Maps + Scout AI
5. No "Confirm" button (removed - confirmation happens in `locations.tsx` flow only)

---

## Execution Order (Dependency-Aware)

```
PARALLEL GROUP 1 (independent - can all run simultaneously):
  Feature 1: Auth Bug Fix            -> frontend-dev
  Feature 2: Google Icon             -> frontend-dev
  Feature 3: Forgot Password         -> frontend-dev
  Feature 5.1: Stats Cards           -> frontend-dev
  Feature 5.2: StopCard Refactor     -> frontend-dev

SEQUENTIAL GROUP 2 (after Group 1):
  Feature 4.0: DB Migration          -> database-engineer
  Feature 4.1: Backend APIs          -> backend-developer (depends on 4.0)
  Feature 4.2: Type Sync             -> data-consistency-guardian (depends on 4.0, 4.1)

PARALLEL GROUP 3 (after Group 2):
  Feature 4.3: Trip Detail UI        -> frontend-dev (depends on 4.2)
  Feature 4.4: Date Picker Confirm   -> frontend-dev (depends on 4.3 DatePickerModal)
  Feature 5.3 Backend: Stop CRUD     -> backend-developer

GROUP 4 (after Group 3):
  Feature 5.3 Frontend: Edit Mode    -> frontend-dev (depends on 5.3 backend + 5.2)
  Feature 5.4: Floating Action Bar   -> frontend-dev (depends on 5.2)

GROUP 5 (after Group 4):
  Feature 5.5: Assembly              -> frontend-dev (depends on 5.1-5.4)

GROUP 6 (final validation):
  Type Sync Verification             -> data-consistency-guardian
  Integration Testing                -> integration-validator
```

---

## NPM Dependencies to Install

```bash
# From travel-reel/ directory:
npx expo install @react-native-community/datetimepicker react-native-draggable-flatlist
```

---

## Manual User Steps Required

1. **Supabase Auth Config:** Add app deep link scheme to Supabase Dashboard > Authentication > URL Configuration > Redirect URLs (for forgot password flow)
2. **Install npm packages:** Run the install command above before implementing Features 4.3+ and 5.3+

---

## Verification Checklist (Manual - NOT tasks for Ralphy)

1. **Feature 1:** Login -> Logout -> Login again. No infinite spinner.
2. **Feature 2:** Visual: Google icon button centered on login + signup. OAuth flow works.
3. **Feature 3:** Full flow: Forgot password -> email -> deep link -> new password -> login.
4. **Feature 4:** Trip detail shows itinerary cards with categories + dates. Date picker works at confirmation and from trip detail.
5. **Feature 5:** Itinerary detail: stats cards correct, timeline view (no checkboxes/distances), edit mode (add/remove/reorder), floating bar (Maps + Scout AI with context).
6. **Tests:** `npm test` passes in both `travel-reel/` and `backend/`
