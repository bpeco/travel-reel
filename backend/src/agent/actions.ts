import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "../config/env";
import { PendingAction } from "../types/chat.types";
import { geocodeLocation } from "../services/places.service";
import { upsertLocation } from "../services/supabase.service";
import { validateItineraryOwnership, getFirstDayId } from "../services/itinerary.service";

const DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000";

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
  const { itineraryId, dayId, placeName, placeId, position } = action.params;

  if (!placeName || !placeId) {
    console.error("[actions:executeAddStop] Missing place info", { placeName, placeId, params: action.params });
    return "Missing place information. Please search for the place again.";
  }

  // Draft mode: client handles local state, just confirm success
  if (itineraryId === DRAFT_ITINERARY_ID) {
    console.log("[actions:executeAddStop] Draft mode — returning success for client-side handling", { placeName });
    return `Successfully added "${placeName}" to your draft itinerary.`;
  }

  // Verify the itinerary belongs to the user
  const validation = await validateItineraryOwnership(itineraryId, userId);
  if (!validation.valid) {
    console.error("[actions:executeAddStop] Itinerary ownership validation failed", { itineraryId, userId, error: validation.error });
    return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again.";
  }

  // Resolve the day_id: use provided or default to first day
  let resolvedDayId: string | undefined = dayId;
  if (!resolvedDayId) {
    const firstDayId = await getFirstDayId(itineraryId);
    if (!firstDayId) {
      console.error("[actions:executeAddStop] No days found for itinerary", { itineraryId });
      return "No days found in this itinerary. Please try again.";
    }
    resolvedDayId = firstDayId;
  }

  // Use pre-resolved locationId from tool if available (avoids redundant geocoding)
  let locationId = action.params.locationId;
  if (!locationId) {
    // Fallback: geocode and upsert (should rarely happen since tool pre-resolves)
    console.log("[actions:executeAddStop] No cached locationId, falling back to geocoding", { placeName });
    const location = await geocodeLocation(placeName, action.params.category);
    if (!location) {
      console.error("[actions:executeAddStop] Geocoding failed for place", { placeName, category: action.params.category });
      return `Could not find location details for "${placeName}". Please try again.`;
    }

    locationId = await upsertLocation({
      name: location.name,
      category: location.category,
      lat: location.lat,
      lng: location.lng,
      city: location.city,
      country: location.country,
      google_place_id: location.placeId,
    });
  }

  const supabase = getSupabase();
  let insertIndex: number;

  if (position !== undefined) {
    // Shift existing stops at or after the target position within the day
    const { data: stopsToShift } = await supabase
      .from("stops")
      .select("id, order_index")
      .eq("itinerary_id", itineraryId)
      .eq("day_id", resolvedDayId)
      .is("deleted_at", null)
      .is("removed_at", null)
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
    // Append to end of the day
    const { data: maxStop } = await supabase
      .from("stops")
      .select("order_index")
      .eq("itinerary_id", itineraryId)
      .eq("day_id", resolvedDayId)
      .is("deleted_at", null)
      .is("removed_at", null)
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();

    insertIndex = (maxStop?.order_index ?? -1) + 1;
  }

  // Insert the new stop with day_id
  const { error: stopError } = await supabase.from("stops").insert({
    itinerary_id: itineraryId,
    day_id: resolvedDayId,
    location_id: locationId,
    order_index: insertIndex,
  });

  if (stopError) {
    console.error("[actions:executeAddStop] Failed to insert stop", { stopError, itineraryId, locationId, resolvedDayId });
    return `Failed to add stop: ${stopError.message}`;
  }

  return `Successfully added "${placeName}" to your itinerary at position ${insertIndex + 1}.`;
}

async function executeRemoveStop(
  action: PendingAction,
  userId: string
): Promise<string> {
  const { itineraryId, stopId, stopName } = action.params;

  if (!stopId) {
    console.error("[actions:executeRemoveStop] Missing stopId", { params: action.params });
    return "Missing stop information. Please try again.";
  }

  // Draft mode: client handles local state, just confirm success
  if (itineraryId === DRAFT_ITINERARY_ID) {
    console.log("[actions:executeRemoveStop] Draft mode — returning success for client-side handling", { stopName });
    return `Successfully removed "${stopName || "the stop"}" from your draft itinerary.`;
  }

  // Verify the itinerary belongs to the user
  const validation = await validateItineraryOwnership(itineraryId, userId);
  if (!validation.valid) {
    console.error("[actions:executeRemoveStop] Itinerary ownership validation failed", { itineraryId, userId, error: validation.error });
    return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again.";
  }

  // Soft delete the stop (using removed_at to match itinerary.service.ts queries)
  const supabase = getSupabase();
  const { error: deleteError } = await supabase
    .from("stops")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", stopId)
    .eq("itinerary_id", itineraryId);

  if (deleteError) {
    console.error("[actions:executeRemoveStop] Failed to soft-delete stop", { deleteError, stopId, itineraryId });
    return `Failed to remove stop: ${deleteError.message}`;
  }

  return `Successfully removed "${stopName || "the stop"}" from your itinerary.`;
}

/** Reset client (for testing) */
export function resetActionsClient(): void {
  _supabase = null;
}
