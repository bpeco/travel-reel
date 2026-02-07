import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { optimizeRoute, haversineDistance, RoutableLocation } from '../utils/routing';

let _supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

export interface ItineraryStop {
  id: string;
  orderIndex: number;
  distanceToNextKm: number | null;
  location: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    placeId: string;
    category: string;
    city: string | null;
    country: string | null;
  };
}

export interface ItineraryResponse {
  id: string;
  name: string;
  status: string;
  reelId: string | null;
  tripId: string;
  createdAt: string;
  plannedDate: string | null;
  stops: ItineraryStop[];
}

export interface ItinerarySummaryResponse {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  reelId: string | null;
  plannedDate: string | null;
  categories: string[];
}

/**
 * Create an optimized itinerary from confirmed location extractions.
 */
export async function createItinerary(params: {
  reelId: string;
  tripId: string;
  userId: string;
}): Promise<ItineraryResponse> {
  const supabase = getSupabase();

  // 1. Validate trip ownership
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id, name')
    .eq('id', params.tripId)
    .eq('user_id', params.userId)
    .is('deleted_at', null)
    .single();

  if (tripError || !trip) {
    throw new Error('Trip not found or access denied');
  }

  // 2. Fetch confirmed, non-removed extractions with resolved locations
  const { data: extractions, error: extError } = await supabase
    .from('location_extractions')
    .select(`
      id,
      resolved_location_id,
      locations:resolved_location_id (
        id,
        name,
        lat,
        lng,
        google_place_id,
        category,
        city,
        country
      )
    `)
    .eq('reel_id', params.reelId)
    .eq('user_confirmed', true)
    .eq('user_removed', false)
    .not('resolved_location_id', 'is', null);

  if (extError) {
    throw new Error(`Failed to fetch extractions: ${extError.message}`);
  }

  // Type assertion for Supabase join
  type ExtractionRow = {
    id: string;
    resolved_location_id: string;
    locations: {
      id: string;
      name: string;
      lat: number;
      lng: number;
      google_place_id: string;
      category: string;
      city: string | null;
      country: string | null;
    } | null;
  };

  const rows = (extractions as unknown as ExtractionRow[]) || [];
  const locationsWithData = rows.filter((r) => r.locations !== null);

  if (locationsWithData.length === 0) {
    throw new Error('No confirmed locations with geocoding data found');
  }

  // 3. Build routable locations and optimize
  const routable: (RoutableLocation & { locationData: ExtractionRow['locations'] })[] =
    locationsWithData.map((r) => ({
      id: r.locations!.id,
      lat: r.locations!.lat,
      lng: r.locations!.lng,
      locationData: r.locations!,
    }));

  const optimized = optimizeRoute(routable);

  // 4. Calculate distances between consecutive stops
  const distances: (number | null)[] = optimized.map((loc, i) => {
    if (i === optimized.length - 1) return null;
    return Math.round(haversineDistance(loc, optimized[i + 1]) * 100) / 100;
  });

  // 5. Create itinerary record
  const itineraryName = `${trip.name} Itinerary`;
  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .insert({
      trip_id: params.tripId,
      reel_id: params.reelId,
      name: itineraryName,
      status: 'draft',
    })
    .select('id, name, status, reel_id, trip_id, created_at, planned_date')
    .single();

  if (itinError || !itinerary) {
    throw new Error(`Failed to create itinerary: ${itinError?.message}`);
  }

  // 6. Insert stops in optimized order
  const stopInserts = optimized.map((loc, index) => ({
    itinerary_id: itinerary.id,
    location_id: loc.id,
    order_index: index,
  }));

  const { data: insertedStops, error: stopsError } = await supabase
    .from('stops')
    .insert(stopInserts)
    .select('id, order_index, location_id');

  if (stopsError) {
    throw new Error(`Failed to create stops: ${stopsError.message}`);
  }

  // 7. Build response
  const stops: ItineraryStop[] = optimized.map((loc, index) => {
    const insertedStop = insertedStops?.find((s) => s.order_index === index);
    return {
      id: insertedStop?.id || '',
      orderIndex: index,
      distanceToNextKm: distances[index],
      location: {
        id: loc.locationData!.id,
        name: loc.locationData!.name,
        lat: loc.locationData!.lat,
        lng: loc.locationData!.lng,
        placeId: loc.locationData!.google_place_id,
        category: loc.locationData!.category,
        city: loc.locationData!.city,
        country: loc.locationData!.country,
      },
    };
  });

  return {
    id: itinerary.id,
    name: itinerary.name,
    status: itinerary.status,
    reelId: itinerary.reel_id,
    tripId: itinerary.trip_id,
    createdAt: itinerary.created_at,
    plannedDate: itinerary.planned_date,
    stops,
  };
}

/**
 * Fetch an itinerary with its stops (ordered).
 */
export async function getItinerary(
  itineraryId: string,
  userId: string
): Promise<ItineraryResponse> {
  const supabase = getSupabase();

  // Fetch itinerary with trip ownership check
  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .select(`
      id, name, status, reel_id, trip_id, created_at, planned_date,
      trips!inner(user_id)
    `)
    .eq('id', itineraryId)
    .is('deleted_at', null)
    .single();

  if (itinError || !itinerary) {
    throw new Error('Itinerary not found');
  }

  // Check ownership
  const tripData = itinerary.trips as unknown as { user_id: string };
  if (tripData.user_id !== userId) {
    throw new Error('Access denied');
  }

  // Fetch stops with locations
  const { data: stops, error: stopsError } = await supabase
    .from('stops')
    .select(`
      id, order_index, user_notes,
      locations:location_id (
        id, name, lat, lng, google_place_id, category, city, country
      )
    `)
    .eq('itinerary_id', itineraryId)
    .is('deleted_at', null)
    .order('order_index', { ascending: true });

  if (stopsError) {
    throw new Error(`Failed to fetch stops: ${stopsError.message}`);
  }

  type StopRow = {
    id: string;
    order_index: number;
    user_notes: string | null;
    locations: {
      id: string;
      name: string;
      lat: number;
      lng: number;
      google_place_id: string;
      category: string;
      city: string | null;
      country: string | null;
    } | null;
  };

  const stopRows = (stops as unknown as StopRow[]) || [];

  // Calculate distances
  const mappedStops: ItineraryStop[] = stopRows
    .filter((s) => s.locations !== null)
    .map((s, i, arr) => {
      const distanceToNext =
        i < arr.length - 1 && arr[i + 1].locations
          ? Math.round(
              haversineDistance(
                { lat: s.locations!.lat, lng: s.locations!.lng },
                { lat: arr[i + 1].locations!.lat, lng: arr[i + 1].locations!.lng }
              ) * 100
            ) / 100
          : null;

      return {
        id: s.id,
        orderIndex: s.order_index,
        distanceToNextKm: distanceToNext,
        location: {
          id: s.locations!.id,
          name: s.locations!.name,
          lat: s.locations!.lat,
          lng: s.locations!.lng,
          placeId: s.locations!.google_place_id,
          category: s.locations!.category,
          city: s.locations!.city,
          country: s.locations!.country,
        },
      };
    });

  return {
    id: itinerary.id,
    name: itinerary.name,
    status: itinerary.status,
    reelId: itinerary.reel_id,
    tripId: itinerary.trip_id,
    createdAt: itinerary.created_at,
    plannedDate: itinerary.planned_date,
    stops: mappedStops,
  };
}

/**
 * List itineraries for a trip (summary, no stops).
 */
export async function getItinerariesForTrip(
  tripId: string,
  userId: string
): Promise<ItinerarySummaryResponse[]> {
  const supabase = getSupabase();

  // Validate ownership
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id')
    .eq('id', tripId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .single();

  if (tripError || !trip) {
    throw new Error('Trip not found or access denied');
  }

  const { data, error } = await supabase
    .from('itineraries')
    .select('id, name, status, created_at, reel_id, planned_date')
    .eq('trip_id', tripId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch itineraries: ${error.message}`);
  }

  const itineraryIds = (data || []).map((row) => row.id);

  // Fetch unique categories per itinerary from stops JOIN locations
  const categoriesMap: Record<string, string[]> = {};

  if (itineraryIds.length > 0) {
    const { data: stopsData, error: stopsError } = await supabase
      .from('stops')
      .select('itinerary_id, locations:location_id (category)')
      .in('itinerary_id', itineraryIds)
      .is('deleted_at', null);

    if (!stopsError && stopsData) {
      type StopCategoryRow = {
        itinerary_id: string;
        locations: { category: string } | null;
      };
      const rows = stopsData as unknown as StopCategoryRow[];
      for (const row of rows) {
        if (row.locations?.category) {
          if (!categoriesMap[row.itinerary_id]) {
            categoriesMap[row.itinerary_id] = [];
          }
          if (!categoriesMap[row.itinerary_id].includes(row.locations.category)) {
            categoriesMap[row.itinerary_id].push(row.locations.category);
          }
        }
      }
    }
  }

  return (data || []).map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    createdAt: row.created_at,
    reelId: row.reel_id,
    plannedDate: row.planned_date,
    categories: categoriesMap[row.id] || [],
  }));
}

/**
 * Validate that an itinerary exists and belongs to a given user.
 * Returns { valid: true, tripId } on success, or { valid: false, error } on failure.
 */
export async function validateItineraryOwnership(
  itineraryId: string,
  userId: string
): Promise<{ valid: true; tripId: string } | { valid: false; error: string }> {
  const supabase = getSupabase();

  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .select('id, trip_id, trips!inner(user_id)')
    .eq('id', itineraryId)
    .is('deleted_at', null)
    .single();

  if (itinError || !itinerary) {
    return {
      valid: false,
      error: `Itinerary not found for ID "${itineraryId}". Use get_trip_details to find valid itinerary IDs.`,
    };
  }

  const tripData = itinerary.trips as unknown as { user_id: string };
  if (tripData.user_id !== userId) {
    return { valid: false, error: "You don't have access to this itinerary." };
  }

  return { valid: true, tripId: itinerary.trip_id };
}

/**
 * Validate that a stop exists within a given itinerary (not soft-deleted).
 */
export async function validateStopInItinerary(
  stopId: string,
  itineraryId: string
): Promise<{ valid: true } | { valid: false; error: string }> {
  const supabase = getSupabase();

  const { data: stop, error } = await supabase
    .from('stops')
    .select('id')
    .eq('id', stopId)
    .eq('itinerary_id', itineraryId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !stop) {
    return {
      valid: false,
      error: `Stop not found for ID "${stopId}" in this itinerary. Use get_itinerary_details to find valid stop IDs.`,
    };
  }

  return { valid: true };
}

/**
 * Update the planned_date for an itinerary with ownership validation.
 */
export async function updateItineraryPlannedDate(
  itineraryId: string,
  userId: string,
  plannedDate: string | null
): Promise<{ id: string; plannedDate: string | null }> {
  const supabase = getSupabase();

  // Validate ownership via trip join
  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .select('id, trip_id, trips!inner(user_id)')
    .eq('id', itineraryId)
    .is('deleted_at', null)
    .single();

  if (itinError || !itinerary) {
    throw new Error('Itinerary not found');
  }

  const tripData = itinerary.trips as unknown as { user_id: string };
  if (tripData.user_id !== userId) {
    throw new Error('Access denied');
  }

  const { data: updated, error: updateError } = await supabase
    .from('itineraries')
    .update({ planned_date: plannedDate })
    .eq('id', itineraryId)
    .select('id, planned_date')
    .single();

  if (updateError || !updated) {
    throw new Error(`Failed to update planned date: ${updateError?.message}`);
  }

  return {
    id: updated.id,
    plannedDate: updated.planned_date,
  };
}

/** Reset client (for testing) */
export function resetItineraryClient(): void {
  _supabase = null;
}
