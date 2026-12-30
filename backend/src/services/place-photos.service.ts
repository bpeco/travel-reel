import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { toPhotoLink } from '../utils/photo-link';
import { fetchPlacePhotoUrl } from './places.service';

/**
 * Google's photo links stop working after a while (it doesn't say when), so
 * links older than this are asked for again. That request is free.
 */
const PHOTO_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

let _supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

export interface LocationWithPhoto {
  id: string;
  google_place_id: string;
  photo_url: string | null;
  cached_at: string | null;
}

function isOld(location: LocationWithPhoto): boolean {
  if (!location.cached_at) return false;
  return Date.now() - new Date(location.cached_at).getTime() > PHOTO_MAX_AGE_MS;
}

/**
 * Get a new photo link for one location and save it.
 * Returns the current link if Google or the database can't be reached.
 */
async function renewPhoto(location: LocationWithPhoto): Promise<string | null> {
  let photoUrl: string | null;
  try {
    photoUrl = await fetchPlacePhotoUrl(location.google_place_id);
  } catch (error) {
    console.warn(`Failed to renew photo of location ${location.id}:`, error);
    return toPhotoLink(location.photo_url);
  }

  // expires_at stays as it was: only the photo is new, not the rest of the place
  const { error } = await getSupabase()
    .from('locations')
    .update({ photo_url: photoUrl, cached_at: new Date().toISOString() })
    .eq('id', location.id);
  if (error) {
    console.warn(`Failed to save photo of location ${location.id}: ${error.message}`);
  }

  return photoUrl;
}

/**
 * Renew the old photo links among these locations.
 * Returns the link to use for each location id. Never throws.
 */
export async function getFreshPhotoUrls(
  locations: LocationWithPhoto[]
): Promise<Map<string, string | null>> {
  const byId = new Map(locations.map((location) => [location.id, location]));

  const entries = await Promise.all(
    [...byId.values()].map(async (location): Promise<[string, string | null]> => {
      if (!isOld(location)) return [location.id, toPhotoLink(location.photo_url)];
      try {
        return [location.id, await renewPhoto(location)];
      } catch (error) {
        console.warn(`Failed to renew photo of location ${location.id}:`, error);
        return [location.id, toPhotoLink(location.photo_url)];
      }
    })
  );

  return new Map(entries);
}

/** Reset client (for testing) */
export function resetPlacePhotosClient(): void {
  _supabase = null;
}
