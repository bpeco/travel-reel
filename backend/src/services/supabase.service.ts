import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';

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

/** Reset client (for testing) */
export function resetSupabaseClient(): void {
  _supabase = null;
}
