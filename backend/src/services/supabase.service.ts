import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { ResolvedLocation, ExtractedLocation, ExtractedPlace } from '../types/job.types';
import { ReelType } from './classification.service';
import { getFreshPhotoUrls } from './place-photos.service';
import { toPhotoLink } from '../utils/photo-link';

let _supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

const FREE_TIER_MONTHLY_LIMIT = 10;

export interface ReelRecord {
  id: string;
  url: string;
  transcript: string | null;
  is_travel_reel: boolean | null;
  processing_status: 'pending' | 'processing' | 'completed' | 'failed';
  error_message: string | null;
}

/**
 * Check if a URL has been previously rejected.
 */
export async function checkRejectedUrl(
  url: string
): Promise<{ rejected: boolean; reason?: string }> {
  const { data, error } = await getSupabase()
    .from('rejected_reel_urls')
    .select('reason')
    .eq('url', url)
    .maybeSingle();

  if (error) throw new Error(`Failed to check rejected URL: ${error.message}`);
  if (data) return { rejected: true, reason: data.reason };
  return { rejected: false };
}

/**
 * Check if the user has hit their monthly reel processing limit.
 */
export async function checkMonthlyLimit(
  userId: string
): Promise<{ allowed: boolean; used: number; limit: number }> {
  // Bypass limit check if DISABLE_REEL_LIMIT is enabled
  const env = getEnv();
  if (env.DISABLE_REEL_LIMIT === true) {
    return { allowed: true, used: 0, limit: Infinity };
  }

  const { data, error } = await getSupabase()
    .from('profiles')
    .select('reels_processed_this_month, subscription_tier')
    .eq('id', userId)
    .single();

  if (error) throw new Error(`Failed to check user limit: ${error.message}`);

  const limit =
    data.subscription_tier === 'premium'
      ? Infinity
      : FREE_TIER_MONTHLY_LIMIT;

  return {
    allowed: data.reels_processed_this_month < limit,
    used: data.reels_processed_this_month,
    limit,
  };
}

/**
 * Validate that a trip belongs to the given user.
 */
export async function validateTripOwnership(
  tripId: string,
  userId: string
): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('trips')
    .select('id')
    .eq('id', tripId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error)
    throw new Error(`Failed to validate trip ownership: ${error.message}`);
  return !!data;
}

export async function getTripDestination(tripId: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from('trips')
    .select('destination')
    .eq('id', tripId)
    .maybeSingle();

  if (error) throw new Error(`Failed to get trip destination: ${error.message}`);
  return data?.destination ?? null;
}

/**
 * Get a reel (without trip_id, since reels are now shared globally via trip_reels).
 */
export async function getReelWithTrip(
  reelId: string
): Promise<{ id: string; url: string } | null> {
  const { data, error } = await getSupabase()
    .from('reels')
    .select('id, url')
    .eq('id', reelId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw new Error(`Failed to get reel: ${error.message}`);
  return data;
}

/**
 * Validate that a user has access to a reel via their trips through trip_reels.
 */
export async function validateReelAccess(
  reelId: string,
  userId: string
): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('trip_reels')
    .select(`
      trip_id,
      trips!inner(user_id)
    `)
    .eq('reel_id', reelId);

  if (error) throw new Error(`Failed to validate reel access: ${error.message}`);
  if (!data || data.length === 0) return false;

  // Check if any of the trips belong to this user
  return data.some((row: any) => row.trips?.user_id === userId);
}

/**
 * Check if a reel with the given URL already exists in the trip.
 * Now uses trip_reels junction table.
 */
export async function checkReelExistsInTrip(
  url: string,
  tripId: string
): Promise<boolean> {
  // First find the reel by URL (exclude failed reels so retries aren't blocked)
  const { data: reel, error: reelError } = await getSupabase()
    .from('reels')
    .select('id')
    .eq('url', url)
    .is('deleted_at', null)
    .neq('processing_status', 'failed')
    .maybeSingle();

  if (reelError) throw new Error(`Failed to check reel: ${reelError.message}`);
  if (!reel) return false;

  // Then check if trip_reels has this combination
  const { data: tripReel, error: tripReelError } = await getSupabase()
    .from('trip_reels')
    .select('id')
    .eq('trip_id', tripId)
    .eq('reel_id', reel.id)
    .maybeSingle();

  if (tripReelError) throw new Error(`Failed to check trip_reels: ${tripReelError.message}`);
  return !!tripReel;
}

/**
 * Create a new reel record in pending status (without trip_id).
 * If a failed reel with the same URL exists, reset it for retry instead of inserting a duplicate.
 */
export async function createReel(
  url: string
): Promise<ReelRecord> {
  // Check if a failed reel with this URL already exists
  const { data: existingReel, error: findError } = await getSupabase()
    .from('reels')
    .select('id')
    .eq('url', url)
    .eq('processing_status', 'failed')
    .is('deleted_at', null)
    .maybeSingle();

  if (findError) throw new Error(`Failed to check existing reel: ${findError.message}`);

  if (existingReel) {
    // Clean up stale reel_locations from the failed attempt
    const { error: deleteLocationsError } = await getSupabase()
      .from('reel_locations')
      .delete()
      .eq('reel_id', existingReel.id);

    if (deleteLocationsError) throw new Error(`Failed to clean up reel locations: ${deleteLocationsError.message}`);

    // Reset the reel to pending for a fresh retry
    const { data: resetReel, error: resetError } = await getSupabase()
      .from('reels')
      .update({
        processing_status: 'pending' as const,
        transcript: null,
        error_message: null,
        reel_type: null,
        is_travel_reel: null,
        recommended_start_location: null,
      })
      .eq('id', existingReel.id)
      .select()
      .single();

    if (resetError) throw new Error(`Failed to reset reel: ${resetError.message}`);
    return resetReel as ReelRecord;
  }

  // No existing failed reel — insert a new one
  const { data, error } = await getSupabase()
    .from('reels')
    .insert({
      url,
      processing_status: 'pending',
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create reel: ${error.message}`);
  return data as ReelRecord;
}

/**
 * Check if a trip_reels junction record already exists for this reel+trip pair.
 */
export async function checkTripReelExists(
  reelId: string,
  tripId: string
): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('trip_reels')
    .select('id')
    .eq('trip_id', tripId)
    .eq('reel_id', reelId)
    .maybeSingle();

  if (error) throw new Error(`Failed to check trip_reels: ${error.message}`);
  return !!data;
}

/**
 * Find an existing reel by URL, or create a new one.
 * If the reel exists (e.g. from a failed prior attempt), resets it to pending.
 */
export async function findOrCreateReel(
  url: string
): Promise<ReelRecord> {
  const { data: existing, error: findError } = await getSupabase()
    .from('reels')
    .select('*')
    .eq('url', url)
    .is('deleted_at', null)
    .maybeSingle();

  if (findError) throw new Error(`Failed to find reel: ${findError.message}`);

  if (existing) {
    const { data: updated, error: updateError } = await getSupabase()
      .from('reels')
      .update({ processing_status: 'pending', error_message: null })
      .eq('id', existing.id)
      .select()
      .single();

    if (updateError) throw new Error(`Failed to reset reel: ${updateError.message}`);
    return updated as ReelRecord;
  }

  return createReel(url);
}

/**
 * Link a reel to a trip via trip_reels junction table.
 */
export async function linkReelToTrip(
  reelId: string,
  tripId: string,
  userId: string
): Promise<void> {
  const { error } = await getSupabase()
    .from('trip_reels')
    .upsert({
      trip_id: tripId,
      reel_id: reelId,
      added_by_user_id: userId,
    }, {
      onConflict: 'trip_id,reel_id',
    });

  if (error) throw new Error(`Failed to link reel to trip: ${error.message}`);
}

/**
 * Update reel processing status.
 */
export async function updateReelStatus(
  reelId: string,
  status: 'processing' | 'completed' | 'failed',
  updates?: {
    transcript?: string;
    is_travel_reel?: boolean;
    error_message?: string;
  }
): Promise<void> {
  const { error } = await getSupabase()
    .from('reels')
    .update({
      processing_status: status,
      ...updates,
    })
    .eq('id', reelId);

  if (error) throw new Error(`Failed to update reel: ${error.message}`);
}

/**
 * Increment the user's monthly reel count.
 */
export async function incrementReelCount(userId: string): Promise<void> {
  const { error } = await getSupabase().rpc('increment_reel_count', {
    user_id_param: userId,
  });

  // Fallback if RPC doesn't exist: manual increment
  if (error) {
    const { data } = await getSupabase()
      .from('profiles')
      .select('reels_processed_this_month')
      .eq('id', userId)
      .single();

    if (data) {
      await getSupabase()
        .from('profiles')
        .update({
          reels_processed_this_month:
            data.reels_processed_this_month + 1,
        })
        .eq('id', userId);
    }
  }
}

/**
 * Cache a rejected URL.
 */
export async function cacheRejectedUrl(
  url: string,
  reason: string
): Promise<void> {
  const { error } = await getSupabase()
    .from('rejected_reel_urls')
    .upsert({ url, reason });

  if (error)
    throw new Error(`Failed to cache rejected URL: ${error.message}`);
}

/**
 * Find a cached location by exact name match, checking if not expired.
 * If country is provided, tries country-filtered lookup first, then falls back to unfiltered.
 */
export async function findCachedLocationByName(
  name: string,
  country?: string
): Promise<ResolvedLocation | null> {
  const now = new Date().toISOString();

  // If country provided, try country-filtered lookup first
  if (country) {
    const { data, error } = await getSupabase()
      .from('locations')
      .select('*')
      .eq('name', name)
      .eq('country', country)
      .gt('expires_at', now)
      .maybeSingle();

    if (error) throw new Error(`Failed to check cached location: ${error.message}`);
    if (data) {
      return {
        name: data.name,
        lat: data.lat,
        lng: data.lng,
        placeId: data.google_place_id,
        category: data.category,
        city: data.city,
        country: data.country,
        photoUrl: toPhotoLink(data.photo_url) ?? undefined,
        rating: data.rating,
        priceLevel: data.price_level,
      };
    }
  }

  // Fallback: unfiltered lookup (backward compatible)
  const { data, error } = await getSupabase()
    .from('locations')
    .select('*')
    .eq('name', name)
    .gt('expires_at', now)
    .maybeSingle();

  if (error) throw new Error(`Failed to check cached location: ${error.message}`);
  if (!data) return null;

  return {
    name: data.name,
    lat: data.lat,
    lng: data.lng,
    placeId: data.google_place_id,
    category: data.category,
    city: data.city,
    country: data.country,
    photoUrl: toPhotoLink(data.photo_url) ?? undefined,
    rating: data.rating,
    priceLevel: data.price_level,
  };
}

/**
 * Upsert a location into the cache.
 */
export async function upsertLocation(location: {
  name: string;
  category: string;
  lat: number;
  lng: number;
  city?: string;
  country?: string;
  google_place_id: string;
  photo_url?: string;
  rating?: number;
  price_level?: number;
}): Promise<string> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 days

  const { data, error } = await getSupabase()
    .from('locations')
    .upsert(
      {
        name: location.name,
        category: location.category,
        lat: location.lat,
        lng: location.lng,
        city: location.city,
        country: location.country,
        google_place_id: location.google_place_id,
        photo_url: location.photo_url,
        rating: location.rating,
        price_level: location.price_level,
        cached_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
      },
      { onConflict: 'google_place_id' }
    )
    .select('id')
    .single();

  if (error) throw new Error(`Failed to upsert location: ${error.message}`);
  return data.id;
}

/**
 * Save a reel location record (renamed from location_extractions to reel_locations).
 */
export async function saveReelLocation(extraction: {
  reel_id: string;
  raw_text: string;
  resolved_location_id?: string;
  context?: string;
  day_number?: number;
  suggested_days?: number;
  highlights?: string[];
}): Promise<void> {
  const { error } = await getSupabase()
    .from('reel_locations')
    .insert({
      reel_id: extraction.reel_id,
      raw_text: extraction.raw_text,
      resolved_location_id: extraction.resolved_location_id,
      context: extraction.context || null,
      day_number: extraction.day_number ?? null,
      suggested_days: extraction.suggested_days ?? null,
      highlights: extraction.highlights ?? null,
    });

  if (error) throw new Error(`Failed to save reel location: ${error.message}`);
}

/**
 * Backward compatibility alias.
 */
export const saveLocationExtraction = saveReelLocation;

/**
 * Find a completed reel by URL (for deduplication).
 * Returns the reel record and its reel locations.
 */
export async function findCompletedReelByUrl(url: string): Promise<{
  reel: ReelRecord & { reel_type?: string };
  locationExtractions: Array<{
    raw_text: string;
    resolved_location_id: string | null;
  }>;
} | null> {
  // Find a completed, travel-related reel with this URL
  const { data: reel, error: reelError } = await getSupabase()
    .from('reels')
    .select('*, reel_type')
    .eq('url', url)
    .eq('processing_status', 'completed')
    .eq('is_travel_reel', true)
    .maybeSingle();

  if (reelError) throw new Error(`Failed to find completed reel: ${reelError.message}`);
  if (!reel) return null;

  // Fetch reel locations for this reel (renamed from location_extractions)
  const { data: extractions, error: extractionsError } = await getSupabase()
    .from('reel_locations')
    .select('raw_text, resolved_location_id')
    .eq('reel_id', reel.id);

  if (extractionsError) throw new Error(`Failed to fetch reel locations: ${extractionsError.message}`);

  return {
    reel: reel as ReelRecord & { reel_type?: string },
    locationExtractions: extractions || [],
  };
}


/**
 * Get locations from reel_locations for a reel.
 */
export async function getLocationsFromReel(
  reelId: string
): Promise<ExtractedLocation[]> {
  const { data, error } = await getSupabase()
    .from('reel_locations')
    .select(`
      raw_text,
      day_number,
      locations:resolved_location_id (
        id,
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
    .eq('reel_id', reelId);

  if (error) throw new Error(`Failed to get locations from reel: ${error.message}`);
  if (!data) return [];

  // Type assertion because Supabase typing doesn't infer joins well
  type ReelLocationRow = {
    raw_text: string;
    day_number: number | null;
    locations: {
      id: string;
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
    } | null;
  };

  const rows = data as unknown as ReelLocationRow[];
  const photoUrls = await getFreshPhotoUrls(
    rows.flatMap((row) => (row.locations ? [row.locations] : []))
  );

  return rows.map((row) => ({
    rawText: row.raw_text,
    dayNumber: row.day_number ?? undefined,
    resolvedLocation: row.locations
      ? {
          name: row.locations.name,
          lat: row.locations.lat,
          lng: row.locations.lng,
          placeId: row.locations.google_place_id,
          category: row.locations.category,
          city: row.locations.city || undefined,
          country: row.locations.country || undefined,
          photoUrl: photoUrls.get(row.locations.id) || undefined,
          rating: row.locations.rating || undefined,
          priceLevel: row.locations.price_level || undefined,
        }
      : undefined,
  }));
}

/**
 * Get places from reel_locations for a recommendations/destination-guide reel.
 */
export async function getPlacesFromReel(
  reelId: string
): Promise<ExtractedPlace[]> {
  const { data, error } = await getSupabase()
    .from('reel_locations')
    .select(`
      raw_text,
      context,
      locations:resolved_location_id (
        id,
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
    .eq('reel_id', reelId);

  if (error) throw new Error(`Failed to get places from reel: ${error.message}`);
  if (!data) return [];

  type ReelLocationRow = {
    raw_text: string;
    context: string | null;
    locations: {
      id: string;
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
    } | null;
  };

  const rows = data as unknown as ReelLocationRow[];
  const photoUrls = await getFreshPhotoUrls(
    rows.flatMap((row) => (row.locations ? [row.locations] : []))
  );

  return rows.map((row) => ({
    rawText: row.raw_text,
    category: row.locations?.category || 'landmarks',
    creatorTip: row.context || undefined,
    resolvedLocation: row.locations
      ? {
          locationId: row.locations.id,
          name: row.locations.name,
          lat: row.locations.lat,
          lng: row.locations.lng,
          placeId: row.locations.google_place_id,
          category: row.locations.category,
          city: row.locations.city || undefined,
          country: row.locations.country || undefined,
          photoUrl: photoUrls.get(row.locations.id) || undefined,
          rating: row.locations.rating || undefined,
          priceLevel: row.locations.price_level || undefined,
        }
      : undefined,
  }));
}

/**
 * Backward compatibility alias.
 */
export const getLocationsFromExtractions = getLocationsFromReel;

/**
 * Update the reel_type for a reel.
 */
export async function updateReelType(
  reelId: string,
  reelType: ReelType
): Promise<void> {
  const { error } = await getSupabase()
    .from('reels')
    .update({ reel_type: reelType })
    .eq('id', reelId);

  if (error) throw new Error(`Failed to update reel type: ${error.message}`);
}

/**
 * Update the recommended_start_location for a reel.
 */
export async function updateRecommendedStart(
  reelId: string,
  recommendedStartLocationName: string | null
): Promise<void> {
  const { error } = await getSupabase()
    .from('reels')
    .update({ recommended_start_location: recommendedStartLocationName })
    .eq('id', reelId);

  if (error) throw new Error(`Failed to update recommended start location: ${error.message}`);
}

/**
 * Get the reel_type for a reel.
 */
export async function getReelType(
  reelId: string
): Promise<ReelType | null> {
  const { data, error } = await getSupabase()
    .from('reels')
    .select('reel_type')
    .eq('id', reelId)
    .maybeSingle();

  if (error) throw new Error(`Failed to get reel type: ${error.message}`);
  return (data?.reel_type as ReelType) ?? null;
}

/**
 * Get the recommended_start_location for a reel.
 */
export async function getRecommendedStart(
  reelId: string
): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from('reels')
    .select('recommended_start_location')
    .eq('id', reelId)
    .maybeSingle();

  if (error) throw new Error(`Failed to get recommended start location: ${error.message}`);
  return data?.recommended_start_location ?? null;
}

/**
 * Check if a user has granted AI data sharing consent.
 */
export async function checkAIConsent(userId: string): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('ai_data_consent_at')
    .eq('id', userId)
    .single();

  if (error) throw new Error(`Failed to check AI consent: ${error.message}`);
  return data.ai_data_consent_at != null;
}

/** Reset client (for testing) */
export function resetSupabaseClient(): void {
  _supabase = null;
}
