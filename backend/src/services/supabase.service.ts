import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { ResolvedLocation, ExtractedLocation } from '../types/job.types';
import { ReelType } from './classification.service';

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
  trip_id: string;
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
 * Get a reel with its trip_id for ownership validation.
 */
export async function getReelWithTrip(
  reelId: string
): Promise<{ id: string; trip_id: string; url: string } | null> {
  const { data, error } = await getSupabase()
    .from('reels')
    .select('id, trip_id, url')
    .eq('id', reelId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw new Error(`Failed to get reel: ${error.message}`);
  return data;
}

/**
 * Check if a reel with the given URL already exists in the trip.
 */
export async function checkReelExistsInTrip(
  url: string,
  tripId: string
): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('reels')
    .select('id')
    .eq('url', url)
    .eq('trip_id', tripId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw new Error(`Failed to check reel in trip: ${error.message}`);
  return !!data;
}

/**
 * Create a new reel record in pending status.
 */
export async function createReel(
  tripId: string,
  url: string
): Promise<ReelRecord> {
  const { data, error } = await getSupabase()
    .from('reels')
    .insert({
      trip_id: tripId,
      url,
      processing_status: 'pending',
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create reel: ${error.message}`);
  return data as ReelRecord;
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
 * Save a location extraction audit record.
 */
export async function saveLocationExtraction(extraction: {
  reel_id: string;
  raw_text: string;
  resolved_location_id?: string;
  context?: string;
  day_number?: number;
  suggested_days?: number;
  highlights?: string[];
}): Promise<void> {
  const { error } = await getSupabase()
    .from('location_extractions')
    .insert({
      reel_id: extraction.reel_id,
      raw_text: extraction.raw_text,
      resolved_location_id: extraction.resolved_location_id,
      context: extraction.context || null,
      day_number: extraction.day_number ?? null,
      suggested_days: extraction.suggested_days ?? null,
      highlights: extraction.highlights ?? null,
      user_confirmed: false,
      user_removed: false,
    });

  if (error) throw new Error(`Failed to save location extraction: ${error.message}`);
}

/**
 * Find a completed reel by URL (for deduplication).
 * Returns the reel record and its location extractions.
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

  // Fetch location extractions for this reel
  const { data: extractions, error: extractionsError } = await getSupabase()
    .from('location_extractions')
    .select('raw_text, resolved_location_id')
    .eq('reel_id', reel.id);

  if (extractionsError) throw new Error(`Failed to fetch location extractions: ${extractionsError.message}`);

  return {
    reel: reel as ReelRecord & { reel_type?: string },
    locationExtractions: extractions || [],
  };
}

/**
 * Copy location extractions from one reel to another.
 */
export async function copyLocationExtractions(
  sourceReelId: string,
  targetReelId: string
): Promise<void> {
  // Fetch source extractions
  const { data: sourceExtractions, error: fetchError } = await getSupabase()
    .from('location_extractions')
    .select('raw_text, resolved_location_id, context, day_number, suggested_days, highlights')
    .eq('reel_id', sourceReelId);

  if (fetchError) throw new Error(`Failed to fetch source extractions: ${fetchError.message}`);
  if (!sourceExtractions || sourceExtractions.length === 0) return;

  // Insert copies for target reel
  const newExtractions = sourceExtractions.map((extraction) => ({
    reel_id: targetReelId,
    raw_text: extraction.raw_text,
    resolved_location_id: extraction.resolved_location_id,
    context: extraction.context,
    day_number: extraction.day_number,
    suggested_days: extraction.suggested_days,
    highlights: extraction.highlights,
    user_confirmed: false,
    user_removed: false,
  }));

  const { error: insertError } = await getSupabase()
    .from('location_extractions')
    .insert(newExtractions);

  if (insertError) throw new Error(`Failed to copy location extractions: ${insertError.message}`);
}

/**
 * Get locations from extractions for a reel.
 */
export async function getLocationsFromExtractions(
  reelId: string
): Promise<ExtractedLocation[]> {
  const { data, error } = await getSupabase()
    .from('location_extractions')
    .select(`
      raw_text,
      day_number,
      locations:resolved_location_id (
        name,
        lat,
        lng,
        google_place_id,
        category,
        city,
        country
      )
    `)
    .eq('reel_id', reelId);

  if (error) throw new Error(`Failed to get locations from extractions: ${error.message}`);
  if (!data) return [];

  // Type assertion because Supabase typing doesn't infer joins well
  type ExtractionRow = {
    raw_text: string;
    day_number: number | null;
    locations: {
      name: string;
      lat: number;
      lng: number;
      google_place_id: string;
      category: string;
      city: string | null;
      country: string | null;
    } | null;
  };

  return (data as unknown as ExtractionRow[]).map((row) => ({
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
        }
      : undefined,
  }));
}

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

/** Reset client (for testing) */
export function resetSupabaseClient(): void {
  _supabase = null;
}
