import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { optimizeRoute, haversineDistance, RoutableLocation } from '../utils/routing';
import { upsertLocation } from './supabase.service';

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
  userNotes: string | null;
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
  stopCount: number;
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
      context,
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
    } | null;
  };

  const rows = (extractions as unknown as ExtractionRow[]) || [];
  const locationsWithData = rows.filter((r) => r.locations !== null);

  if (locationsWithData.length === 0) {
    throw new Error('No confirmed locations with geocoding data found');
  }

  // 3. Build routable locations and optimize
  const routable: (RoutableLocation & { locationData: ExtractionRow['locations']; context: string | null })[] =
    locationsWithData.map((r) => ({
      id: r.locations!.id,
      lat: r.locations!.lat,
      lng: r.locations!.lng,
      locationData: r.locations!,
      context: r.context,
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
    user_notes: loc.context || null,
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
      userNotes: loc.context || null,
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
    .is('removed_at', null)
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
        userNotes: s.user_notes || null,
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

  // Fetch unique categories and stop counts per itinerary from stops JOIN locations
  const categoriesMap: Record<string, string[]> = {};
  const stopCountMap: Record<string, number> = {};

  if (itineraryIds.length > 0) {
    const { data: stopsData, error: stopsError } = await supabase
      .from('stops')
      .select('itinerary_id, locations:location_id (category)')
      .in('itinerary_id', itineraryIds)
      .is('deleted_at', null)
      .is('removed_at', null);

    if (!stopsError && stopsData) {
      type StopCategoryRow = {
        itinerary_id: string;
        locations: { category: string } | null;
      };
      const rows = stopsData as unknown as StopCategoryRow[];
      for (const row of rows) {
        // Count stops
        stopCountMap[row.itinerary_id] = (stopCountMap[row.itinerary_id] || 0) + 1;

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
    stopCount: stopCountMap[row.id] || 0,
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
    .is('removed_at', null)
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
 * Update an itinerary's name and/or planned_date with ownership validation.
 */
export async function updateItinerary(
  itineraryId: string,
  userId: string,
  updates: { plannedDate?: string | null; name?: string }
): Promise<{ id: string; plannedDate: string | null; name: string }> {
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

  // Build update payload dynamically
  const payload: Record<string, unknown> = {};
  if (updates.plannedDate !== undefined) {
    payload.planned_date = updates.plannedDate;
  }
  if (updates.name !== undefined) {
    payload.name = updates.name;
  }

  const { data: updated, error: updateError } = await supabase
    .from('itineraries')
    .update(payload)
    .eq('id', itineraryId)
    .select('id, planned_date, name')
    .single();

  if (updateError || !updated) {
    throw new Error(`Failed to update itinerary: ${updateError?.message}`);
  }

  return {
    id: updated.id,
    plannedDate: updated.planned_date,
    name: updated.name,
  };
}

/**
 * Add a stop to an itinerary with geocoded location data.
 */
export async function addStop(params: {
  itineraryId: string;
  userId: string;
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  category: string;
  city?: string;
  country?: string;
}): Promise<ItineraryStop> {
  const supabase = getSupabase();

  // 1. Validate itinerary ownership
  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // 2. Upsert location to cache
  const locationId = await upsertLocation({
    name: params.name,
    category: params.category,
    lat: params.lat,
    lng: params.lng,
    city: params.city,
    country: params.country,
    google_place_id: params.placeId,
  });

  // 3. Get current max order_index for this itinerary
  const { data: maxStopData, error: maxError } = await supabase
    .from('stops')
    .select('order_index')
    .eq('itinerary_id', params.itineraryId)
    .is('deleted_at', null)
    .is('removed_at', null)
    .order('order_index', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (maxError) {
    throw new Error(`Failed to fetch max order_index: ${maxError.message}`);
  }

  const newOrderIndex = maxStopData ? maxStopData.order_index + 1 : 0;

  // 4. Insert stop
  const { data: newStop, error: insertError } = await supabase
    .from('stops')
    .insert({
      itinerary_id: params.itineraryId,
      location_id: locationId,
      order_index: newOrderIndex,
    })
    .select('id, order_index')
    .single();

  if (insertError || !newStop) {
    throw new Error(`Failed to insert stop: ${insertError?.message}`);
  }

  // 5. Return ItineraryStop
  return {
    id: newStop.id,
    orderIndex: newStop.order_index,
    distanceToNextKm: null,
    userNotes: null,
    location: {
      id: locationId,
      name: params.name,
      lat: params.lat,
      lng: params.lng,
      placeId: params.placeId,
      category: params.category,
      city: params.city || null,
      country: params.country || null,
    },
  };
}

/**
 * Soft delete a stop and reindex remaining stops.
 */
export async function removeStop(params: {
  itineraryId: string;
  stopId: string;
  userId: string;
}): Promise<void> {
  const supabase = getSupabase();

  // 1. Validate itinerary ownership
  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // 2. Validate stop exists in itinerary
  const stopValidation = await validateStopInItinerary(params.stopId, params.itineraryId);
  if (!stopValidation.valid) {
    throw new Error(stopValidation.error);
  }

  // 3. Soft-remove the stop (set removed_at for traceability)
  const { error: deleteError } = await supabase
    .from('stops')
    .update({ removed_at: new Date().toISOString() })
    .eq('id', params.stopId);

  if (deleteError) {
    throw new Error(`Failed to remove stop: ${deleteError.message}`);
  }

  // 4. Reindex remaining stops
  const { data: remainingStops, error: fetchError } = await supabase
    .from('stops')
    .select('id, order_index')
    .eq('itinerary_id', params.itineraryId)
    .is('deleted_at', null)
    .is('removed_at', null)
    .order('order_index', { ascending: true });

  if (fetchError) {
    throw new Error(`Failed to fetch remaining stops: ${fetchError.message}`);
  }

  // Update each stop with new sequential index
  if (remainingStops && remainingStops.length > 0) {
    for (let i = 0; i < remainingStops.length; i++) {
      const { error: updateError } = await supabase
        .from('stops')
        .update({ order_index: i })
        .eq('id', remainingStops[i].id);

      if (updateError) {
        throw new Error(`Failed to reindex stop ${remainingStops[i].id}: ${updateError.message}`);
      }
    }
  }
}

/**
 * Reorder stops by array of stopIds.
 */
export async function reorderStops(params: {
  itineraryId: string;
  userId: string;
  stopIds: string[];
}): Promise<void> {
  const supabase = getSupabase();

  // 1. Validate itinerary ownership
  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // 2. Update each stop with its array index
  for (let i = 0; i < params.stopIds.length; i++) {
    const stopId = params.stopIds[i];

    // Validate each stop belongs to this itinerary
    const stopValidation = await validateStopInItinerary(stopId, params.itineraryId);
    if (!stopValidation.valid) {
      throw new Error(stopValidation.error);
    }

    const { error: updateError } = await supabase
      .from('stops')
      .update({ order_index: i })
      .eq('id', stopId);

    if (updateError) {
      throw new Error(`Failed to update order for stop ${stopId}: ${updateError.message}`);
    }
  }
}

/**
 * Create a confirmed itinerary with explicit stops (no DB extraction lookup).
 * Used when the frontend builds the stop list locally and sends it on confirm.
 */
export async function createConfirmedItinerary(params: {
  tripId: string;
  reelId: string;
  userId: string;
  itineraryName: string;
  plannedDate?: string | null;
  stops: Array<{ locationId: string; orderIndex: number; userNotes?: string | null }>;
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

  // 2. Create itinerary record with status 'confirmed'
  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .insert({
      trip_id: params.tripId,
      reel_id: params.reelId,
      name: params.itineraryName,
      status: 'confirmed',
      planned_date: params.plannedDate ?? null,
    })
    .select('id, name, status, reel_id, trip_id, created_at, planned_date')
    .single();

  if (itinError || !itinerary) {
    throw new Error(`Failed to create itinerary: ${itinError?.message}`);
  }

  // 3. Insert stops from provided array
  const stopInserts = params.stops.map((s) => ({
    itinerary_id: itinerary.id,
    location_id: s.locationId,
    order_index: s.orderIndex,
    user_notes: s.userNotes ?? null,
  }));

  const { data: insertedStops, error: stopsError } = await supabase
    .from('stops')
    .insert(stopInserts)
    .select('id, order_index, user_notes, location_id');

  if (stopsError) {
    throw new Error(`Failed to create stops: ${stopsError.message}`);
  }

  // 4. Fetch location data for all stops
  const locationIds = params.stops.map((s) => s.locationId);
  const { data: locationsData, error: locError } = await supabase
    .from('locations')
    .select('id, name, lat, lng, google_place_id, category, city, country')
    .in('id', locationIds);

  if (locError) {
    throw new Error(`Failed to fetch locations: ${locError.message}`);
  }

  const locationMap = new Map(
    (locationsData || []).map((loc) => [loc.id, loc])
  );

  // 5. Build response with distances
  const orderedStops = (insertedStops || []).sort((a, b) => a.order_index - b.order_index);
  const stops: ItineraryStop[] = orderedStops.map((s, i) => {
    const loc = locationMap.get(s.location_id);
    const nextStop = i < orderedStops.length - 1 ? orderedStops[i + 1] : null;
    const nextLoc = nextStop ? locationMap.get(nextStop.location_id) : null;

    const distanceToNext =
      loc && nextLoc
        ? Math.round(haversineDistance({ lat: loc.lat, lng: loc.lng }, { lat: nextLoc.lat, lng: nextLoc.lng }) * 100) / 100
        : null;

    return {
      id: s.id,
      orderIndex: s.order_index,
      distanceToNextKm: distanceToNext,
      userNotes: s.user_notes || null,
      location: {
        id: loc?.id || '',
        name: loc?.name || '',
        lat: loc?.lat || 0,
        lng: loc?.lng || 0,
        placeId: loc?.google_place_id || '',
        category: loc?.category || '',
        city: loc?.city || null,
        country: loc?.country || null,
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

/** Reset client (for testing) */
export function resetItineraryClient(): void {
  _supabase = null;
}
