import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { getFreshPhotoUrls } from './place-photos.service';

let _supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

export interface TripPlace {
  id: string;
  trip_id: string;
  location_id: string;
  category: string;
  creator_tip: string | null;
  source: 'reel_extraction' | 'manual';
  reel_id: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface TripPlaceWithLocation extends TripPlace {
  location: {
    name: string;
    lat: number;
    lng: number;
    google_place_id: string;
    category: string;
    city: string | null;
    country: string | null;
    photo_url: string | null;
    rating: number | null;
    price_level: number | null;
  };
}

/**
 * Bulk save places to a trip (upserts on trip_id + location_id).
 */
export async function bulkSavePlaces(params: {
  tripId: string;
  reelId?: string;
  places: Array<{
    locationId: string;
    category: string;
    creatorTip?: string;
  }>;
}): Promise<TripPlace[]> {
  const source = params.reelId ? 'reel_extraction' : 'manual';

  const records = params.places.map((place) => ({
    trip_id: params.tripId,
    location_id: place.locationId,
    category: place.category,
    creator_tip: place.creatorTip || null,
    source,
    reel_id: params.reelId || null,
  }));

  const { data, error } = await getSupabase()
    .from('trip_places')
    .upsert(records, {
      onConflict: 'trip_id,location_id',
    })
    .select();

  if (error) throw new Error(`Failed to save trip places: ${error.message}`);
  return data as TripPlace[];
}

/**
 * List saved places for a trip with optional category filter.
 */
export async function listTripPlaces(
  tripId: string,
  category?: string
): Promise<TripPlaceWithLocation[]> {
  let query = getSupabase()
    .from('trip_places')
    .select(`
      *,
      location:locations!inner (
        name,
        lat,
        lng,
        google_place_id,
        category,
        city,
        country,
        photo_url,
        rating,
        price_level,
        cached_at
      )
    `)
    .eq('trip_id', tripId)
    .is('deleted_at', null);

  if (category) {
    query = query.eq('category', category);
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) throw new Error(`Failed to list trip places: ${error.message}`);

  // Type assertion for joined data
  type TripPlaceRow = {
    id: string;
    trip_id: string;
    location_id: string;
    category: string;
    creator_tip: string | null;
    source: string;
    reel_id: string | null;
    created_at: string;
    deleted_at: string | null;
    location: {
      name: string;
      lat: number;
      lng: number;
      google_place_id: string;
      category: string;
      city: string | null;
      country: string | null;
      photo_url: string | null;
      rating: number | null;
      price_level: number | null;
      cached_at: string | null;
    };
  };

  const rows = data as unknown as TripPlaceRow[];
  const photoUrls = await getFreshPhotoUrls(
    rows.map((row) => ({ ...row.location, id: row.location_id }))
  );

  return rows.map(({ location: { cached_at: _cachedAt, ...location }, ...row }) => ({
    id: row.id,
    trip_id: row.trip_id,
    location_id: row.location_id,
    category: row.category,
    creator_tip: row.creator_tip,
    source: row.source as 'reel_extraction' | 'manual',
    reel_id: row.reel_id,
    created_at: row.created_at,
    deleted_at: row.deleted_at,
    location: { ...location, photo_url: photoUrls.get(row.location_id) ?? null },
  }));
}

/**
 * Soft-delete a trip place.
 */
export async function deleteTripPlace(placeId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('trip_places')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', placeId);

  if (error) throw new Error(`Failed to delete trip place: ${error.message}`);
}

/** Reset client (for testing) */
export function resetTripPlacesClient(): void {
  _supabase = null;
}
