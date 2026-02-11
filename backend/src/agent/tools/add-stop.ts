import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { validateItineraryOwnership } from "../../services/itinerary.service";
import { upsertLocation } from "../../services/supabase.service";
import { geocodeLocation } from "../../services/places.service";
import { mutationRateLimiter } from "../rate-limiter";

const DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000";

const schema = z.object({
  itineraryId: z.string().uuid().describe("The itinerary ID to add the stop to. Use 00000000-0000-0000-0000-000000000000 for draft/unsaved itineraries."),
  dayId: z.string().uuid().optional().describe("The day ID within the itinerary to add the stop to. If omitted, adds to the first day. Use get_itinerary_details to see day IDs."),
  placeName: z.string().describe("The name of the place to add"),
  placeId: z.string().describe("The Google Place ID from search results"),
  position: z.number().int().min(0).optional()
    .describe("0-based index where to insert the stop. If omitted, appends to end. Use get_itinerary_details to see current stop order_index values."),
  lat: z.number().optional().describe("Latitude from search_nearby_places results"),
  lng: z.number().optional().describe("Longitude from search_nearby_places results"),
  category: z.string().optional().describe("Category from search_nearby_places results"),
  city: z.string().optional().describe("City from search_nearby_places results"),
  country: z.string().optional().describe("Country from search_nearby_places results"),
});

export const addStopTool = (tool as any)(
  async ({ itineraryId, dayId, placeName, placeId, position, lat, lng, category, city, country }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) {
      console.error("[add-stop tool] No userId in config", { configurable: config?.configurable });
      return JSON.stringify({ error: "User not authenticated" });
    }

    const rateResult = mutationRateLimiter.check(userId);
    if (!rateResult.allowed) {
      console.warn("[add-stop tool] Rate limited", { userId });
      return JSON.stringify({ error: "Too many actions. Please wait a moment before making more changes." });
    }

    // Skip DB validation for draft itineraries (creation mode)
    if (itineraryId !== DRAFT_ITINERARY_ID) {
      const validation = await validateItineraryOwnership(itineraryId, userId);
      if (!validation.valid) {
        console.error("[add-stop tool] Ownership validation failed", { itineraryId, userId, error: validation.error });
        return JSON.stringify({ error: validation.error });
      }
    }

    // Resolve full location data: use provided coords or fallback to geocoding
    let resolvedLat = lat;
    let resolvedLng = lng;
    let resolvedCategory = category || 'attraction';
    let resolvedCity = city;
    let resolvedCountry = country;

    if (resolvedLat == null || resolvedLng == null) {
      const geocoded = await geocodeLocation(placeName, category);
      if (!geocoded) {
        console.error("[add-stop tool] Geocoding failed", { placeName, category });
        return JSON.stringify({ error: `Could not resolve location for "${placeName}"` });
      }
      resolvedLat = geocoded.lat;
      resolvedLng = geocoded.lng;
      resolvedCategory = geocoded.category || resolvedCategory;
      resolvedCity = geocoded.city || resolvedCity;
      resolvedCountry = geocoded.country || resolvedCountry;
    }

    // Upsert into locations cache to get a Supabase UUID
    let locationId: string;
    try {
      locationId = await upsertLocation({
        name: placeName,
        category: resolvedCategory,
        lat: resolvedLat,
        lng: resolvedLng,
        city: resolvedCity,
        country: resolvedCountry,
        google_place_id: placeId,
      });
    } catch (err) {
      console.error("[add-stop tool] Failed to upsert location", { placeName, placeId, err });
      return JSON.stringify({ error: `Failed to cache location: ${err instanceof Error ? err.message : 'unknown error'}` });
    }

    const description = position !== undefined
      ? `Add "${placeName}" to the itinerary at position ${position + 1}`
      : `Add "${placeName}" to the end of the itinerary`;

    // Return a pending action marker - the route handler will intercept this
    return JSON.stringify({
      __pending_action__: true,
      type: "add_stop",
      description,
      params: {
        itineraryId,
        dayId,
        placeName,
        placeId,
        locationId,
        lat: resolvedLat,
        lng: resolvedLng,
        category: resolvedCategory,
        city: resolvedCity,
        country: resolvedCountry,
        ...(position !== undefined && { position }),
      },
    });
  },
  {
    name: "add_stop_to_itinerary",
    description: "Propose adding a new stop to an itinerary. This will require user confirmation before executing. You must have the place name and Google Place ID from a previous search_nearby_places call. Include lat, lng, category, city, and country from the search results.",
    schema,
  }
);
