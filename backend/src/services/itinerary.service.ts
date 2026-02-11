import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';
import { optimizeRoute, haversineDistance, RoutableLocation } from '../utils/routing';
import { upsertLocation, getRecommendedStart } from './supabase.service';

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

export interface ItineraryDayResponse {
  id: string;
  dayNumber: number;
  name: string | null;
  plannedDate: string | null;
  stops: ItineraryStop[];
}

export interface ItineraryResponse {
  id: string;
  name: string;
  status: string;
  reelId: string | null;
  tripId: string;
  createdAt: string;
  days: ItineraryDayResponse[];
}

export interface ItinerarySummaryResponse {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  reelId: string | null;
  dayCount: number;
  categories: string[];
  stopCount: number;
}

// Helper: compute distances between consecutive stops
function computeDistances(stops: ItineraryStop[]): ItineraryStop[] {
  return stops.map((s, i) => {
    if (i < stops.length - 1) {
      const next = stops[i + 1];
      return {
        ...s,
        distanceToNextKm:
          Math.round(
            haversineDistance(
              { lat: s.location.lat, lng: s.location.lng },
              { lat: next.location.lat, lng: next.location.lng }
            ) * 100
          ) / 100,
      };
    }
    return { ...s, distanceToNextKm: null };
  });
}

// Helper: build ItineraryStop[] from raw DB rows
type StopRow = {
  id: string;
  order_index: number;
  user_notes: string | null;
  day_id: string | null;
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

function mapStopRows(rows: StopRow[]): ItineraryStop[] {
  const stops: ItineraryStop[] = rows
    .filter((s) => s.locations !== null)
    .map((s) => ({
      id: s.id,
      orderIndex: s.order_index,
      distanceToNextKm: null,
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
    }));
  return computeDistances(stops);
}

/**
 * Create an optimized itinerary from confirmed location extractions.
 * Creates 1 itinerary with 1 day containing all stops.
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

  const recommendedStartName = await getRecommendedStart(params.reelId);
  let startIndex: number | undefined;

  if (recommendedStartName) {
    startIndex = routable.findIndex(
      (loc) => loc.locationData!.name === recommendedStartName
    );
    if (startIndex === -1) {
      startIndex = undefined;
    }
  }

  const optimized = optimizeRoute(routable, startIndex);

  // 4. Create itinerary record
  const itineraryName = `${trip.name} Itinerary`;
  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .insert({
      trip_id: params.tripId,
      reel_id: params.reelId,
      name: itineraryName,
      status: 'draft',
    })
    .select('id, name, status, reel_id, trip_id, created_at')
    .single();

  if (itinError || !itinerary) {
    throw new Error(`Failed to create itinerary: ${itinError?.message}`);
  }

  // 5. Create default day
  const { data: day, error: dayError } = await supabase
    .from('itinerary_days')
    .insert({
      itinerary_id: itinerary.id,
      day_number: 1,
      name: null,
      planned_date: null,
    })
    .select('id, day_number, name, planned_date')
    .single();

  if (dayError || !day) {
    throw new Error(`Failed to create day: ${dayError?.message}`);
  }

  // 6. Insert stops in optimized order with day_id
  const stopInserts = optimized.map((loc, index) => ({
    itinerary_id: itinerary.id,
    day_id: day.id,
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
  const distances: (number | null)[] = optimized.map((loc, i) => {
    if (i === optimized.length - 1) return null;
    return Math.round(haversineDistance(loc, optimized[i + 1]) * 100) / 100;
  });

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
    days: [{
      id: day.id,
      dayNumber: day.day_number,
      name: day.name,
      plannedDate: day.planned_date,
      stops,
    }],
  };
}

/**
 * Fetch an itinerary with its days and stops (ordered).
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
      id, name, status, reel_id, trip_id, created_at,
      trips!inner(user_id)
    `)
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

  // Fetch days
  const { data: days, error: daysError } = await supabase
    .from('itinerary_days')
    .select('id, day_number, name, planned_date')
    .eq('itinerary_id', itineraryId)
    .is('deleted_at', null)
    .order('day_number', { ascending: true });

  if (daysError) {
    throw new Error(`Failed to fetch days: ${daysError.message}`);
  }

  const dayIds = (days || []).map((d) => d.id);

  // Fetch all stops for all days at once
  let allStopRows: StopRow[] = [];
  if (dayIds.length > 0) {
    const { data: stops, error: stopsError } = await supabase
      .from('stops')
      .select(`
        id, order_index, user_notes, day_id,
        locations:location_id (
          id, name, lat, lng, google_place_id, category, city, country
        )
      `)
      .eq('itinerary_id', itineraryId)
      .in('day_id', dayIds)
      .is('deleted_at', null)
      .is('removed_at', null)
      .order('order_index', { ascending: true });

    if (stopsError) {
      throw new Error(`Failed to fetch stops: ${stopsError.message}`);
    }
    allStopRows = (stops as unknown as StopRow[]) || [];
  }

  // Group stops by day_id
  const stopsByDay: Record<string, StopRow[]> = {};
  for (const row of allStopRows) {
    const dayId = row.day_id || '';
    if (!stopsByDay[dayId]) stopsByDay[dayId] = [];
    stopsByDay[dayId].push(row);
  }

  const daysResponse: ItineraryDayResponse[] = (days || []).map((d) => ({
    id: d.id,
    dayNumber: d.day_number,
    name: d.name,
    plannedDate: d.planned_date,
    stops: mapStopRows(stopsByDay[d.id] || []),
  }));

  return {
    id: itinerary.id,
    name: itinerary.name,
    status: itinerary.status,
    reelId: itinerary.reel_id,
    tripId: itinerary.trip_id,
    createdAt: itinerary.created_at,
    days: daysResponse,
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
    .select('id, name, status, created_at, reel_id')
    .eq('trip_id', tripId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch itineraries: ${error.message}`);
  }

  const itineraryIds = (data || []).map((row) => row.id);

  // Fetch day counts per itinerary
  const dayCountMap: Record<string, number> = {};
  const categoriesMap: Record<string, string[]> = {};
  const stopCountMap: Record<string, number> = {};

  if (itineraryIds.length > 0) {
    // Day counts
    const { data: daysData, error: daysError } = await supabase
      .from('itinerary_days')
      .select('itinerary_id')
      .in('itinerary_id', itineraryIds)
      .is('deleted_at', null);

    if (!daysError && daysData) {
      for (const row of daysData) {
        dayCountMap[row.itinerary_id] = (dayCountMap[row.itinerary_id] || 0) + 1;
      }
    }

    // Stop counts + categories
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
    dayCount: dayCountMap[row.id] || 0,
    categories: categoriesMap[row.id] || [],
    stopCount: stopCountMap[row.id] || 0,
  }));
}

/**
 * List itineraries for a trip WITH full stop+location data (for trip map view).
 */
export async function getItinerariesWithStopsForTrip(
  tripId: string,
  userId: string
): Promise<(ItinerarySummaryResponse & { days: ItineraryDayResponse[] })[]> {
  const supabase = getSupabase();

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
    .select('id, name, status, created_at, reel_id')
    .eq('trip_id', tripId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch itineraries: ${error.message}`);
  }

  const itineraryIds = (data || []).map((row) => row.id);

  if (itineraryIds.length === 0) {
    return [];
  }

  // Fetch all days
  const { data: daysData, error: daysError } = await supabase
    .from('itinerary_days')
    .select('id, itinerary_id, day_number, name, planned_date')
    .in('itinerary_id', itineraryIds)
    .is('deleted_at', null)
    .order('day_number', { ascending: true });

  if (daysError) {
    throw new Error(`Failed to fetch days: ${daysError.message}`);
  }

  const dayIds = (daysData || []).map((d) => d.id);

  // Fetch all stops with locations
  let allStopRows: (StopRow & { itinerary_id: string })[] = [];
  if (dayIds.length > 0) {
    const { data: stopsData, error: stopsError } = await supabase
      .from('stops')
      .select(`
        id, itinerary_id, order_index, user_notes, day_id,
        locations:location_id (
          id, name, lat, lng, google_place_id, category, city, country
        )
      `)
      .in('itinerary_id', itineraryIds)
      .is('deleted_at', null)
      .is('removed_at', null)
      .order('order_index', { ascending: true });

    if (stopsError) {
      throw new Error(`Failed to fetch stops: ${stopsError.message}`);
    }
    allStopRows = (stopsData as unknown as (StopRow & { itinerary_id: string })[]) || [];
  }

  // Group days by itinerary
  const daysByItinerary: Record<string, typeof daysData> = {};
  for (const day of daysData || []) {
    if (!daysByItinerary[day.itinerary_id]) daysByItinerary[day.itinerary_id] = [];
    daysByItinerary[day.itinerary_id].push(day);
  }

  // Group stops by day_id
  const stopsByDay: Record<string, StopRow[]> = {};
  const categoriesMap: Record<string, string[]> = {};
  const stopCountMap: Record<string, number> = {};

  for (const row of allStopRows) {
    if (!row.locations) continue;
    const dayId = row.day_id || '';
    if (!stopsByDay[dayId]) stopsByDay[dayId] = [];
    stopsByDay[dayId].push(row);

    const itinId = row.itinerary_id;
    stopCountMap[itinId] = (stopCountMap[itinId] || 0) + 1;
    if (!categoriesMap[itinId]) categoriesMap[itinId] = [];
    if (row.locations.category && !categoriesMap[itinId].includes(row.locations.category)) {
      categoriesMap[itinId].push(row.locations.category);
    }
  }

  return (data || []).map((row) => {
    const itinDays = daysByItinerary[row.id] || [];
    const daysResponse: ItineraryDayResponse[] = itinDays.map((d) => ({
      id: d.id,
      dayNumber: d.day_number,
      name: d.name,
      plannedDate: d.planned_date,
      stops: mapStopRows(stopsByDay[d.id] || []),
    }));

    return {
      id: row.id,
      name: row.name,
      status: row.status,
      createdAt: row.created_at,
      reelId: row.reel_id,
      dayCount: itinDays.length,
      categories: categoriesMap[row.id] || [],
      stopCount: stopCountMap[row.id] || 0,
      days: daysResponse,
    };
  });
}

/**
 * Validate that an itinerary exists and belongs to a given user.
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
 * Update an itinerary's name with ownership validation.
 */
export async function updateItinerary(
  itineraryId: string,
  userId: string,
  updates: { name?: string }
): Promise<{ id: string; name: string }> {
  const supabase = getSupabase();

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

  const payload: Record<string, unknown> = {};
  if (updates.name !== undefined) {
    payload.name = updates.name;
  }

  const { data: updated, error: updateError } = await supabase
    .from('itineraries')
    .update(payload)
    .eq('id', itineraryId)
    .select('id, name')
    .single();

  if (updateError || !updated) {
    throw new Error(`Failed to update itinerary: ${updateError?.message}`);
  }

  return {
    id: updated.id,
    name: updated.name,
  };
}

/**
 * Add a stop to a specific day of an itinerary.
 */
export async function addStop(params: {
  itineraryId: string;
  dayId: string;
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

  // 3. Get current max order_index for this day
  const { data: maxStopData, error: maxError } = await supabase
    .from('stops')
    .select('order_index')
    .eq('itinerary_id', params.itineraryId)
    .eq('day_id', params.dayId)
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
      day_id: params.dayId,
      location_id: locationId,
      order_index: newOrderIndex,
    })
    .select('id, order_index')
    .single();

  if (insertError || !newStop) {
    throw new Error(`Failed to insert stop: ${insertError?.message}`);
  }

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
 * Soft delete a stop and reindex remaining stops within its day.
 */
export async function removeStop(params: {
  itineraryId: string;
  stopId: string;
  userId: string;
}): Promise<void> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const stopValidation = await validateStopInItinerary(params.stopId, params.itineraryId);
  if (!stopValidation.valid) {
    throw new Error(stopValidation.error);
  }

  // Get the stop's day_id before removing
  const { data: stopData } = await supabase
    .from('stops')
    .select('day_id')
    .eq('id', params.stopId)
    .single();

  const dayId = stopData?.day_id;

  // Soft-remove
  const { error: deleteError } = await supabase
    .from('stops')
    .update({ removed_at: new Date().toISOString() })
    .eq('id', params.stopId);

  if (deleteError) {
    throw new Error(`Failed to remove stop: ${deleteError.message}`);
  }

  // Reindex remaining stops within the same day
  if (dayId) {
    const { data: remainingStops, error: fetchError } = await supabase
      .from('stops')
      .select('id, order_index')
      .eq('itinerary_id', params.itineraryId)
      .eq('day_id', dayId)
      .is('deleted_at', null)
      .is('removed_at', null)
      .order('order_index', { ascending: true });

    if (fetchError) {
      throw new Error(`Failed to fetch remaining stops: ${fetchError.message}`);
    }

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
}

/**
 * Reorder stops within a specific day by array of stopIds.
 */
export async function reorderStops(params: {
  itineraryId: string;
  dayId: string;
  userId: string;
  stopIds: string[];
}): Promise<void> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  for (let i = 0; i < params.stopIds.length; i++) {
    const stopId = params.stopIds[i];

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
 * Create a confirmed itinerary with explicit days and stops.
 */
export async function createConfirmedItinerary(params: {
  tripId: string;
  reelId: string;
  userId: string;
  itineraryName: string;
  days: Array<{
    dayNumber: number;
    name?: string | null;
    plannedDate?: string | null;
    stops: Array<{ locationId: string; orderIndex: number; userNotes?: string | null }>;
  }>;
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

  // 2. Create itinerary record
  const { data: itinerary, error: itinError } = await supabase
    .from('itineraries')
    .insert({
      trip_id: params.tripId,
      reel_id: params.reelId,
      name: params.itineraryName,
      status: 'confirmed',
    })
    .select('id, name, status, reel_id, trip_id, created_at')
    .single();

  if (itinError || !itinerary) {
    throw new Error(`Failed to create itinerary: ${itinError?.message}`);
  }

  // 3. Collect all location IDs we need to fetch
  const allLocationIds = new Set<string>();
  for (const day of params.days) {
    for (const stop of day.stops) {
      allLocationIds.add(stop.locationId);
    }
  }

  // 4. Fetch location data for all stops at once
  const { data: locationsData, error: locError } = await supabase
    .from('locations')
    .select('id, name, lat, lng, google_place_id, category, city, country')
    .in('id', Array.from(allLocationIds));

  if (locError) {
    throw new Error(`Failed to fetch locations: ${locError.message}`);
  }

  const locationMap = new Map(
    (locationsData || []).map((loc) => [loc.id, loc])
  );

  // 5. Create days and stops
  const daysResponse: ItineraryDayResponse[] = [];

  for (const dayParams of params.days) {
    // Create day
    const { data: day, error: dayError } = await supabase
      .from('itinerary_days')
      .insert({
        itinerary_id: itinerary.id,
        day_number: dayParams.dayNumber,
        name: dayParams.name ?? null,
        planned_date: dayParams.plannedDate ?? null,
      })
      .select('id, day_number, name, planned_date')
      .single();

    if (dayError || !day) {
      throw new Error(`Failed to create day ${dayParams.dayNumber}: ${dayError?.message}`);
    }

    // Create stops for this day
    if (dayParams.stops.length > 0) {
      const stopInserts = dayParams.stops.map((s) => ({
        itinerary_id: itinerary.id,
        day_id: day.id,
        location_id: s.locationId,
        order_index: s.orderIndex,
        user_notes: s.userNotes ?? null,
      }));

      const { data: insertedStops, error: stopsError } = await supabase
        .from('stops')
        .insert(stopInserts)
        .select('id, order_index, user_notes, location_id');

      if (stopsError) {
        throw new Error(`Failed to create stops for day ${dayParams.dayNumber}: ${stopsError.message}`);
      }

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

      daysResponse.push({
        id: day.id,
        dayNumber: day.day_number,
        name: day.name,
        plannedDate: day.planned_date,
        stops,
      });
    } else {
      daysResponse.push({
        id: day.id,
        dayNumber: day.day_number,
        name: day.name,
        plannedDate: day.planned_date,
        stops: [],
      });
    }
  }

  return {
    id: itinerary.id,
    name: itinerary.name,
    status: itinerary.status,
    reelId: itinerary.reel_id,
    tripId: itinerary.trip_id,
    createdAt: itinerary.created_at,
    days: daysResponse,
  };
}

// ── Day Management ──

/**
 * Add a new day to an itinerary.
 */
export async function addDay(params: {
  itineraryId: string;
  userId: string;
  name?: string | null;
  plannedDate?: string | null;
}): Promise<ItineraryDayResponse> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Get current max day_number
  const { data: maxDay } = await supabase
    .from('itinerary_days')
    .select('day_number')
    .eq('itinerary_id', params.itineraryId)
    .is('deleted_at', null)
    .order('day_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  const newDayNumber = (maxDay?.day_number ?? 0) + 1;

  const { data: day, error } = await supabase
    .from('itinerary_days')
    .insert({
      itinerary_id: params.itineraryId,
      day_number: newDayNumber,
      name: params.name ?? null,
      planned_date: params.plannedDate ?? null,
    })
    .select('id, day_number, name, planned_date')
    .single();

  if (error || !day) {
    throw new Error(`Failed to add day: ${error?.message}`);
  }

  return {
    id: day.id,
    dayNumber: day.day_number,
    name: day.name,
    plannedDate: day.planned_date,
    stops: [],
  };
}

/**
 * Soft-delete a day and its stops.
 */
export async function removeDay(params: {
  itineraryId: string;
  dayId: string;
  userId: string;
}): Promise<void> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Soft-delete stops in this day
  await supabase
    .from('stops')
    .update({ removed_at: new Date().toISOString() })
    .eq('itinerary_id', params.itineraryId)
    .eq('day_id', params.dayId)
    .is('removed_at', null);

  // Soft-delete the day
  const { error } = await supabase
    .from('itinerary_days')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', params.dayId)
    .eq('itinerary_id', params.itineraryId);

  if (error) {
    throw new Error(`Failed to remove day: ${error.message}`);
  }

  // Re-number remaining days
  const { data: remainingDays } = await supabase
    .from('itinerary_days')
    .select('id')
    .eq('itinerary_id', params.itineraryId)
    .is('deleted_at', null)
    .order('day_number', { ascending: true });

  if (remainingDays) {
    for (let i = 0; i < remainingDays.length; i++) {
      await supabase
        .from('itinerary_days')
        .update({ day_number: i + 1 })
        .eq('id', remainingDays[i].id);
    }
  }
}

/**
 * Update a day's name and/or planned_date.
 */
export async function updateDay(params: {
  itineraryId: string;
  dayId: string;
  userId: string;
  name?: string | null;
  plannedDate?: string | null;
}): Promise<ItineraryDayResponse> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const payload: Record<string, unknown> = {};
  if (params.name !== undefined) payload.name = params.name;
  if (params.plannedDate !== undefined) payload.planned_date = params.plannedDate;

  const { data: day, error } = await supabase
    .from('itinerary_days')
    .update(payload)
    .eq('id', params.dayId)
    .eq('itinerary_id', params.itineraryId)
    .is('deleted_at', null)
    .select('id, day_number, name, planned_date')
    .single();

  if (error || !day) {
    throw new Error(`Failed to update day: ${error?.message}`);
  }

  return {
    id: day.id,
    dayNumber: day.day_number,
    name: day.name,
    plannedDate: day.planned_date,
    stops: [], // Caller should re-fetch if needed
  };
}

/**
 * Reorder days by array of dayIds.
 */
export async function reorderDays(params: {
  itineraryId: string;
  userId: string;
  dayIds: string[];
}): Promise<void> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  for (let i = 0; i < params.dayIds.length; i++) {
    const { error } = await supabase
      .from('itinerary_days')
      .update({ day_number: i + 1 })
      .eq('id', params.dayIds[i])
      .eq('itinerary_id', params.itineraryId);

    if (error) {
      throw new Error(`Failed to reorder day ${params.dayIds[i]}: ${error.message}`);
    }
  }
}

/**
 * Move a stop from one day to another.
 */
export async function moveStopBetweenDays(params: {
  itineraryId: string;
  stopId: string;
  targetDayId: string;
  userId: string;
  targetOrderIndex?: number;
}): Promise<void> {
  const supabase = getSupabase();

  const validation = await validateItineraryOwnership(params.itineraryId, params.userId);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const stopValidation = await validateStopInItinerary(params.stopId, params.itineraryId);
  if (!stopValidation.valid) {
    throw new Error(stopValidation.error);
  }

  // Get current stop's day_id for reindexing source day
  const { data: stopData } = await supabase
    .from('stops')
    .select('day_id')
    .eq('id', params.stopId)
    .single();

  const sourceDayId = stopData?.day_id;

  // Determine target order_index
  let targetIndex: number;
  if (params.targetOrderIndex !== undefined) {
    targetIndex = params.targetOrderIndex;
  } else {
    const { data: maxStop } = await supabase
      .from('stops')
      .select('order_index')
      .eq('itinerary_id', params.itineraryId)
      .eq('day_id', params.targetDayId)
      .is('deleted_at', null)
      .is('removed_at', null)
      .order('order_index', { ascending: false })
      .limit(1)
      .maybeSingle();

    targetIndex = (maxStop?.order_index ?? -1) + 1;
  }

  // Move the stop
  const { error: moveError } = await supabase
    .from('stops')
    .update({ day_id: params.targetDayId, order_index: targetIndex })
    .eq('id', params.stopId);

  if (moveError) {
    throw new Error(`Failed to move stop: ${moveError.message}`);
  }

  // Reindex source day
  if (sourceDayId && sourceDayId !== params.targetDayId) {
    const { data: sourceStops } = await supabase
      .from('stops')
      .select('id')
      .eq('itinerary_id', params.itineraryId)
      .eq('day_id', sourceDayId)
      .is('deleted_at', null)
      .is('removed_at', null)
      .order('order_index', { ascending: true });

    if (sourceStops) {
      for (let i = 0; i < sourceStops.length; i++) {
        await supabase
          .from('stops')
          .update({ order_index: i })
          .eq('id', sourceStops[i].id);
      }
    }
  }
}

/**
 * Get the first day ID for an itinerary (for Scout AI default).
 */
export async function getFirstDayId(itineraryId: string): Promise<string | null> {
  const supabase = getSupabase();

  const { data } = await supabase
    .from('itinerary_days')
    .select('id')
    .eq('itinerary_id', itineraryId)
    .is('deleted_at', null)
    .order('day_number', { ascending: true })
    .limit(1)
    .maybeSingle();

  return data?.id || null;
}

/** Reset client (for testing) */
export function resetItineraryClient(): void {
  _supabase = null;
}
