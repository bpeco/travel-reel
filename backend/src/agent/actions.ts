import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "../config/env";
import { PendingAction } from "../types/chat.types";
import { geocodeLocation } from "../services/places.service";
import { upsertLocation } from "../services/supabase.service";
import { validateItineraryOwnership } from "../services/itinerary.service";

let _supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

export async function executeConfirmedAction(
  action: PendingAction,
  userId: string
): Promise<string> {
  switch (action.type) {
    case "add_stop":
      return executeAddStop(action, userId);
    case "remove_stop":
      return executeRemoveStop(action, userId);
    default:
      return "Unknown action type.";
  }
}

async function executeAddStop(
  action: PendingAction,
  userId: string
): Promise<string> {
  const { itineraryId, placeName, placeId, position } = action.params;

  if (!placeName || !placeId) {
    return "Missing place information. Please search for the place again.";
  }

  // Verify the itinerary belongs to the user
  const validation = await validateItineraryOwnership(itineraryId, userId);
  if (!validation.valid) {
    return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again.";
  }

  // Geocode the place to get full details
  const location = await geocodeLocation(placeName);
  if (!location) {
    return `Could not find location details for "${placeName}". Please try again.`;
  }

  // Upsert into locations cache
  const locationId = await upsertLocation({
    name: location.name,
    category: location.category,
    lat: location.lat,
    lng: location.lng,
    city: location.city,
    country: location.country,
    google_place_id: location.placeId,
  });

  const supabase = getSupabase();
  let insertIndex: number;

  if (position !== undefined) {
    // Shift existing stops at or after the target position (desc order to avoid conflicts)
    const { data: stopsToShift } = await supabase
      .from("stops")
      .select("id, order_index")
      .eq("itinerary_id", itineraryId)
      .is("deleted_at", null)
      .gte("order_index", position)
      .order("order_index", { ascending: false });

    for (const stop of stopsToShift || []) {
      await supabase
        .from("stops")
        .update({ order_index: stop.order_index + 1 })
        .eq("id", stop.id);
    }

    insertIndex = position;
  } else {
    // Append to end (default behavior)
    const { data: maxStop } = await supabase
      .from("stops")
      .select("order_index")
      .eq("itinerary_id", itineraryId)
      .is("deleted_at", null)
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();

    insertIndex = (maxStop?.order_index ?? -1) + 1;
  }

  // Insert the new stop
  const { error: stopError } = await supabase.from("stops").insert({
    itinerary_id: itineraryId,
    location_id: locationId,
    order_index: insertIndex,
  });

  if (stopError) {
    return `Failed to add stop: ${stopError.message}`;
  }

  return `Successfully added "${location.name}" to your itinerary at position ${insertIndex + 1}.`;
}

async function executeRemoveStop(
  action: PendingAction,
  userId: string
): Promise<string> {
  const { itineraryId, stopId, stopName } = action.params;

  if (!stopId) {
    return "Missing stop information. Please try again.";
  }

  // Verify the itinerary belongs to the user
  const validation = await validateItineraryOwnership(itineraryId, userId);
  if (!validation.valid) {
    return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again.";
  }

  // Soft delete the stop
  const supabase = getSupabase();
  const { error: deleteError } = await supabase
    .from("stops")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", stopId)
    .eq("itinerary_id", itineraryId);

  if (deleteError) {
    return `Failed to remove stop: ${deleteError.message}`;
  }

  return `Successfully removed "${stopName || "the stop"}" from your itinerary.`;
}

/** Reset client (for testing) */
export function resetActionsClient(): void {
  _supabase = null;
}
