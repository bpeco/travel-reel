# Database Schema (Supabase PostgreSQL)

## Tables (12 total)

```sql
profiles:
  - id (UUID, FK -> auth.users.id, PK)
  - email (VARCHAR)
  - display_name (VARCHAR, nullable)
  - google_id (VARCHAR, nullable)
  - apple_refresh_token (VARCHAR, nullable)        -- Apple Sign-In token revocation
  - ai_data_consent_at (TIMESTAMPTZ, nullable)     -- Apple 5.1.1(i) compliance
  - reels_processed_this_month (INT, nullable, default 0)
  - subscription_tier (ENUM: 'free'|'premium', nullable, default 'free')
  - created_at, updated_at, deleted_at (TIMESTAMPTZ)

trips:
  - id (UUID, PK, default gen_random_uuid())
  - user_id (UUID, FK -> profiles.id)
  - name (VARCHAR)
  - description (TEXT, nullable)
  - destination (TEXT, nullable)
  - start_date (DATE, nullable)
  - end_date (DATE, nullable)
  - cover_image (TEXT, nullable)
  - created_at, updated_at, deleted_at (TIMESTAMPTZ)

reels:                                              -- Shared across trips via trip_reels
  - id (UUID, PK, default gen_random_uuid())
  - url (VARCHAR, unique)
  - transcript (TEXT, nullable)
  - is_travel_reel (BOOLEAN, nullable)
  - processing_status (ENUM: 'pending'|'processing'|'completed'|'failed')
  - reel_type (TEXT, nullable, CHECK: 'single-day'|'multi-day'|'destination-guide'|'city-guide'|'recommendations')
  - recommended_start_location (TEXT, nullable)
  - error_message (TEXT, nullable)
  - created_at, updated_at, deleted_at (TIMESTAMPTZ)

trip_reels:                                         -- Many-to-many junction
  - id (UUID, PK), trip_id (FK -> trips), reel_id (FK -> reels)
  - added_by_user_id (UUID, FK -> profiles)
  - created_at (TIMESTAMPTZ)
  - UNIQUE(trip_id, reel_id)

reel_locations:                                     -- Extracted locations from a reel
  - id (UUID, PK), reel_id (FK -> reels)
  - raw_text (VARCHAR)
  - resolved_location_id (UUID, FK -> locations, nullable)
  - context (TEXT, nullable)
  - day_number (INT, nullable)                      -- For multi-day reels
  - suggested_days (INT, nullable)                  -- For destination-guide
  - highlights (TEXT[], nullable)                   -- For destination-guide
  - created_at (TIMESTAMPTZ)

itineraries:
  - id (UUID, PK), trip_id (FK -> trips), reel_id (FK -> reels, nullable)
  - name (VARCHAR)
  - status (ENUM: 'draft'|'confirmed'|'archived')
  - num_days (INT, default 0)                       -- Auto-synced via trigger
  - created_at, updated_at, deleted_at (TIMESTAMPTZ)

itinerary_days:
  - id (UUID, PK), itinerary_id (FK -> itineraries)
  - day_number (INT)
  - name (VARCHAR, nullable)
  - planned_date (DATE, nullable)
  - created_at (TIMESTAMPTZ), deleted_at (TIMESTAMPTZ, nullable)
  - UNIQUE(itinerary_id, day_number)

locations:                                          -- Cache table, NO soft delete
  - id (UUID, PK)
  - name (VARCHAR), category (VARCHAR)
  - lat (DECIMAL), lng (DECIMAL)
  - city (VARCHAR, nullable), country (VARCHAR, nullable)
  - google_place_id (VARCHAR, unique)
  - photo_url (TEXT, nullable)
  - rating (DECIMAL, nullable, CHECK: 1.0-5.0)
  - price_level (INT, nullable, CHECK: 0-4)
  - cached_at, expires_at (TIMESTAMPTZ, default now() + 60 days)

stops:
  - id (UUID, PK), itinerary_id (FK -> itineraries)
  - location_id (FK -> locations), day_id (FK -> itinerary_days, nullable)
  - order_index (INT)
  - user_notes (TEXT, nullable)
  - created_at, deleted_at (TIMESTAMPTZ)            -- removed_at consolidated into deleted_at

trip_places:                                        -- Saved places for a trip
  - id (UUID, PK), trip_id (FK -> trips), location_id (FK -> locations)
  - reel_id (FK -> reels, nullable)
  - category (VARCHAR), creator_tip (TEXT, nullable)
  - source (VARCHAR, default 'reel_extraction')
  - created_at, deleted_at (TIMESTAMPTZ)
  - UNIQUE(trip_id, location_id)

rejected_reel_urls:                                 -- Cache table
  - url (VARCHAR, PK), reason (VARCHAR), created_at (TIMESTAMPTZ)

waitlist_emails:                                    -- Old waitlist; no longer blocks signup (20261230_120000)
  - email (VARCHAR, PK), name (VARCHAR, nullable)
  - status (VARCHAR, default 'pending', CHECK: 'pending'|'approved')
  - created_at, approved_at (TIMESTAMPTZ)
```

## Enums

- `processing_status`: 'pending', 'processing', 'completed', 'failed'
- `itinerary_status`: 'draft', 'confirmed', 'archived'
- `subscription_tier`: 'free', 'premium'

## Relationships

```
profiles <-1:N- trips <-1:N- itineraries <-1:N- itinerary_days
                  |                |                  |
                  |                +--1:N-- stops ----+ (day_id)
                  |                           |
trips <-N:M-> reels (via trip_reels)    locations (cache)
                  |                           |
            reel_locations ------------------+ (resolved_location_id)

trips <-1:N- trip_places -N:1-> locations
                  +------N:1-> reels (source reel, optional)
```

## Storage

- `trip-covers` bucket (public, 5MB limit, jpeg/jpg/png/webp)

## Functions & Triggers

| Function | Trigger | Target |
|----------|---------|--------|
| `handle_new_user()` | `on_auth_user_created` (AFTER INSERT) | auth.users -> profiles |
| `handle_updated_at()` | `profiles_updated_at`, `trips_updated_at`, `set_reels_updated_at` (BEFORE UPDATE) | Sets updated_at = NOW() |
| `update_updated_at_column()` | `update_itineraries_updated_at` (BEFORE UPDATE) | itineraries |
| `sync_itinerary_num_days()` | `trg_sync_itinerary_num_days` (AFTER INSERT/UPDATE/DELETE) | itinerary_days -> itineraries.num_days |

## Scheduled Jobs (pg_cron)

| Job | Schedule | What it does |
|-----|----------|--------------|
| `reset-monthly-reel-count` | `0 0 1 * *` (UTC) | Sets `profiles.reels_processed_this_month` back to 0 |

## RLS Policies

All tables have RLS enabled:

- **profiles**: SELECT/INSERT/UPDATE own (auth.uid() = id); users can't change their own `subscription_tier` or `reels_processed_this_month`
- **trips**: SELECT/INSERT/UPDATE own (auth.uid() = user_id)
- **reels**: INSERT by authenticated; SELECT/UPDATE via trip_reels -> trips ownership chain
- **trip_reels**: SELECT/INSERT/DELETE for own trips (via trips.user_id)
- **reel_locations**: SELECT/UPDATE via trip_reels -> trips ownership chain
- **itineraries**: Full CRUD via trips ownership + service_role bypass; SELECT filters deleted_at IS NULL
- **itinerary_days**: Full CRUD via itineraries -> trips + service_role bypass; SELECT filters deleted_at IS NULL
- **stops**: Full CRUD via itineraries -> trips + service_role bypass; SELECT filters deleted_at IS NULL
- **locations**: Authenticated SELECT only (shared cache, read-only)
- **trip_places**: Full CRUD via trips ownership
- **rejected_reel_urls**: Authenticated SELECT; service_role INSERT + bypass
- **waitlist_emails**: INSERT by anyone; service_role full access

## Indexes

- **trips**: idx_trips_user_id, trips_start_date_idx (WHERE deleted_at IS NULL)
- **reels**: idx_reels_url, reels_url_key (unique)
- **trip_reels**: idx_trip_reels_trip_id, idx_trip_reels_reel_id, unique(trip_id, reel_id)
- **reel_locations**: idx_location_extractions_reel_id
- **itineraries**: idx_itineraries_trip_id, idx_itineraries_reel_id
- **itinerary_days**: unique(itinerary_id, day_number)
- **locations**: idx_locations_name, idx_locations_expires_at, unique(google_place_id)
- **stops**: idx_stops_itinerary_id, idx_stops_order_index, idx_stops_active (WHERE deleted_at IS NULL)
- **trip_places**: idx_trip_places_trip_id, idx_trip_places_location_id, idx_trip_places_reel_id (WHERE NOT NULL), idx_trip_places_deleted_at (WHERE NULL), unique(trip_id, location_id)
