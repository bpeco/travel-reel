-- ============================================================
-- Reelify: Full Schema Migration
-- Run this in Supabase SQL Editor on new projects to replicate
-- the complete production schema.
-- ============================================================

-- ===================
-- 1. ENUMS
-- ===================
CREATE TYPE processing_status AS ENUM ('pending', 'processing', 'completed', 'failed');
CREATE TYPE itinerary_status AS ENUM ('draft', 'confirmed', 'archived');
CREATE TYPE subscription_tier AS ENUM ('free', 'premium');

-- ===================
-- 2. FUNCTIONS
-- ===================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_itinerary_num_days()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  target_itinerary_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_itinerary_id := OLD.itinerary_id;
  ELSE
    target_itinerary_id := NEW.itinerary_id;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.itinerary_id IS DISTINCT FROM NEW.itinerary_id THEN
    UPDATE public.itineraries
    SET num_days = (
      SELECT COUNT(*) FROM public.itinerary_days d
      WHERE d.itinerary_id = OLD.itinerary_id AND d.deleted_at IS NULL
    )
    WHERE id = OLD.itinerary_id;
  END IF;

  UPDATE public.itineraries
  SET num_days = (
    SELECT COUNT(*) FROM public.itinerary_days d
    WHERE d.itinerary_id = target_itinerary_id AND d.deleted_at IS NULL
  )
  WHERE id = target_itinerary_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- ===================
-- 3. TABLES
-- ===================

-- profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR NOT NULL,
  display_name VARCHAR,
  google_id VARCHAR,
  apple_refresh_token TEXT,
  ai_data_consent_at TIMESTAMPTZ,
  reels_processed_this_month INT DEFAULT 0,
  subscription_tier subscription_tier DEFAULT 'free',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- trips
CREATE TABLE public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  name VARCHAR NOT NULL,
  description TEXT,
  destination TEXT,
  start_date DATE,
  end_date DATE,
  cover_image TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- reels
CREATE TABLE public.reels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url VARCHAR NOT NULL UNIQUE,
  transcript TEXT,
  is_travel_reel BOOLEAN,
  processing_status processing_status NOT NULL DEFAULT 'pending',
  reel_type TEXT DEFAULT 'single-day' CHECK (reel_type = ANY (ARRAY['single-day', 'multi-day', 'destination-guide', 'recommendations'])),
  recommended_start_location TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- rejected_reel_urls
CREATE TABLE public.rejected_reel_urls (
  url VARCHAR PRIMARY KEY,
  reason VARCHAR NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- locations (cache table)
CREATE TABLE public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL,
  category VARCHAR NOT NULL CHECK (category IN ('gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature')),
  lat NUMERIC NOT NULL,
  lng NUMERIC NOT NULL,
  city VARCHAR,
  country VARCHAR,
  google_place_id VARCHAR NOT NULL UNIQUE,
  photo_url TEXT,
  rating NUMERIC CHECK (rating IS NULL OR (rating >= 1.0 AND rating <= 5.0)),
  price_level INT CHECK (price_level IS NULL OR (price_level >= 0 AND price_level <= 4)),
  cached_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT (now() + interval '60 days')
);

-- trip_reels (junction table)
CREATE TABLE public.trip_reels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id),
  reel_id UUID NOT NULL REFERENCES public.reels(id),
  added_by_user_id UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(trip_id, reel_id)
);

-- reel_locations
CREATE TABLE public.reel_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reel_id UUID NOT NULL REFERENCES public.reels(id),
  raw_text VARCHAR NOT NULL,
  resolved_location_id UUID REFERENCES public.locations(id),
  context TEXT,
  day_number INT,
  suggested_days INT,
  highlights TEXT[],
  created_at TIMESTAMPTZ DEFAULT now()
);

-- itineraries
CREATE TABLE public.itineraries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id),
  reel_id UUID REFERENCES public.reels(id),
  name VARCHAR NOT NULL,
  status itinerary_status NOT NULL DEFAULT 'draft',
  num_days INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- itinerary_days
CREATE TABLE public.itinerary_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id UUID NOT NULL REFERENCES public.itineraries(id),
  day_number INT NOT NULL,
  name VARCHAR,
  planned_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE(itinerary_id, day_number)
);

-- stops
CREATE TABLE public.stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id UUID NOT NULL REFERENCES public.itineraries(id),
  location_id UUID NOT NULL REFERENCES public.locations(id),
  day_id UUID REFERENCES public.itinerary_days(id),
  order_index INT NOT NULL,
  user_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
COMMENT ON COLUMN public.stops.deleted_at IS 'Soft delete timestamp - set when stop is removed by user or day is deleted. NULL = active.';

-- trip_places
CREATE TABLE public.trip_places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id),
  location_id UUID NOT NULL REFERENCES public.locations(id),
  reel_id UUID REFERENCES public.reels(id),
  category VARCHAR NOT NULL CHECK (category IN ('gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature')),
  creator_tip TEXT,
  source VARCHAR NOT NULL DEFAULT 'reel_extraction',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE(trip_id, location_id)
);

-- ===================
-- 4. TRIGGERS
-- ===================

-- Auth trigger: auto-create profile on signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at triggers
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER trips_updated_at
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER set_reels_updated_at
  BEFORE UPDATE ON public.reels
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER update_itineraries_updated_at
  BEFORE UPDATE ON public.itineraries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Sync itinerary num_days on day changes
CREATE TRIGGER trg_sync_itinerary_num_days
  AFTER INSERT OR DELETE OR UPDATE ON public.itinerary_days
  FOR EACH ROW EXECUTE FUNCTION sync_itinerary_num_days();

-- ===================
-- 5. RLS POLICIES
-- ===================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rejected_reel_urls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itineraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_places ENABLE ROW LEVEL SECURITY;

-- profiles policies
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- trips policies
CREATE POLICY "Users can view own trips" ON public.trips FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own trips" ON public.trips FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own trips" ON public.trips FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- reels policies
CREATE POLICY "Authenticated users can insert reels" ON public.reels FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Users can view reels in their trips" ON public.reels FOR SELECT USING (
  EXISTS (SELECT 1 FROM trip_reels tr JOIN trips t ON t.id = tr.trip_id WHERE tr.reel_id = reels.id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);
CREATE POLICY "Users can update reels in their trips" ON public.reels FOR UPDATE USING (
  EXISTS (SELECT 1 FROM trip_reels tr JOIN trips t ON t.id = tr.trip_id WHERE tr.reel_id = reels.id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);

-- rejected_reel_urls policies
CREATE POLICY "All authenticated users can view rejected URLs" ON public.rejected_reel_urls FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Only service role can insert rejected URLs" ON public.rejected_reel_urls FOR INSERT WITH CHECK (auth.role() = 'service_role');
CREATE POLICY "Service role bypass rejected_reel_urls" ON public.rejected_reel_urls FOR ALL USING (auth.role() = 'service_role');

-- locations policies
CREATE POLICY "locations_select_authenticated" ON public.locations FOR SELECT TO authenticated USING (true);

-- trip_reels policies
CREATE POLICY "Users can view their own trip_reels" ON public.trip_reels FOR SELECT USING (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_reels.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);
CREATE POLICY "Users can add reels to their own trips" ON public.trip_reels FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_reels.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);
CREATE POLICY "Users can remove reels from their own trips" ON public.trip_reels FOR DELETE USING (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_reels.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);

-- reel_locations policies
CREATE POLICY "Users can view reel_locations for their trip reels" ON public.reel_locations FOR SELECT USING (
  EXISTS (SELECT 1 FROM trip_reels tr JOIN trips t ON t.id = tr.trip_id JOIN reels r ON r.id = tr.reel_id WHERE tr.reel_id = reel_locations.reel_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL AND r.deleted_at IS NULL)
);
CREATE POLICY "Users can update reel_locations for their trip reels" ON public.reel_locations FOR UPDATE USING (
  EXISTS (SELECT 1 FROM trip_reels tr JOIN trips t ON t.id = tr.trip_id JOIN reels r ON r.id = tr.reel_id WHERE tr.reel_id = reel_locations.reel_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL AND r.deleted_at IS NULL)
);

-- itineraries policies
CREATE POLICY "Service role bypass itineraries" ON public.itineraries FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Users can view own itineraries" ON public.itineraries FOR SELECT USING (
  EXISTS (SELECT 1 FROM trips WHERE trips.id = itineraries.trip_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL) AND deleted_at IS NULL
);
CREATE POLICY "Users can insert own itineraries" ON public.itineraries FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM trips WHERE trips.id = itineraries.trip_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL)
);
CREATE POLICY "Users can update own itineraries" ON public.itineraries FOR UPDATE USING (
  EXISTS (SELECT 1 FROM trips WHERE trips.id = itineraries.trip_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL)
);
CREATE POLICY "Users can delete own itineraries" ON public.itineraries FOR DELETE USING (
  EXISTS (SELECT 1 FROM trips WHERE trips.id = itineraries.trip_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL)
);

-- itinerary_days policies
CREATE POLICY "Service role bypass itinerary_days" ON public.itinerary_days FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Users can view own itinerary_days" ON public.itinerary_days FOR SELECT USING (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = itinerary_days.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL) AND deleted_at IS NULL
);
CREATE POLICY "Users can insert own itinerary_days" ON public.itinerary_days FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = itinerary_days.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL)
);
CREATE POLICY "Users can update own itinerary_days" ON public.itinerary_days FOR UPDATE USING (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = itinerary_days.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL)
);
CREATE POLICY "Users can delete own itinerary_days" ON public.itinerary_days FOR DELETE USING (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = itinerary_days.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL)
);

-- stops policies
CREATE POLICY "Service role bypass stops" ON public.stops FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Users can view own stops" ON public.stops FOR SELECT USING (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = stops.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL) AND deleted_at IS NULL
);
CREATE POLICY "Users can insert own stops" ON public.stops FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = stops.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL)
);
CREATE POLICY "Users can update own stops" ON public.stops FOR UPDATE USING (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = stops.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL)
);
CREATE POLICY "Users can delete own stops" ON public.stops FOR DELETE USING (
  EXISTS (SELECT 1 FROM itineraries JOIN trips ON trips.id = itineraries.trip_id WHERE itineraries.id = stops.itinerary_id AND trips.user_id = auth.uid() AND trips.deleted_at IS NULL AND itineraries.deleted_at IS NULL)
);

-- trip_places policies
CREATE POLICY "Users can view their trip places" ON public.trip_places FOR SELECT USING (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_places.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);
CREATE POLICY "Users can add places to their trips" ON public.trip_places FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_places.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);
CREATE POLICY "Users can update their trip places" ON public.trip_places FOR UPDATE USING (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_places.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);
CREATE POLICY "Users can delete their trip places" ON public.trip_places FOR DELETE USING (
  EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_places.trip_id AND t.user_id = auth.uid() AND t.deleted_at IS NULL)
);

-- ===================
-- 6. INDEXES
-- ===================

CREATE INDEX IF NOT EXISTS idx_trips_user_id ON public.trips (user_id);
CREATE INDEX IF NOT EXISTS trips_start_date_idx ON public.trips (start_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_reels_url ON public.reels (url);
CREATE INDEX IF NOT EXISTS idx_trip_reels_trip_id ON public.trip_reels (trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_reels_reel_id ON public.trip_reels (reel_id);
CREATE INDEX IF NOT EXISTS idx_location_extractions_reel_id ON public.reel_locations (reel_id);
CREATE INDEX IF NOT EXISTS idx_itineraries_trip_id ON public.itineraries (trip_id);
CREATE INDEX IF NOT EXISTS idx_itineraries_reel_id ON public.itineraries (reel_id);
CREATE INDEX IF NOT EXISTS idx_locations_name ON public.locations (name);
CREATE INDEX IF NOT EXISTS idx_locations_expires_at ON public.locations (expires_at);
CREATE INDEX IF NOT EXISTS idx_stops_itinerary_id ON public.stops (itinerary_id);
CREATE INDEX IF NOT EXISTS idx_stops_order_index ON public.stops (itinerary_id, order_index);
CREATE INDEX IF NOT EXISTS idx_stops_active ON public.stops (itinerary_id, day_id, order_index) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_trip_places_trip_id ON public.trip_places (trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_places_location_id ON public.trip_places (location_id);
CREATE INDEX IF NOT EXISTS idx_trip_places_reel_id ON public.trip_places (reel_id) WHERE reel_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_trip_places_deleted_at ON public.trip_places (deleted_at) WHERE deleted_at IS NULL;

-- ===================
-- 7. STORAGE
-- ===================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('trip-covers', 'trip-covers', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;
