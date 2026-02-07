import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { validateItineraryOwnership } from "../../services/itinerary.service";

const DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000";

const schema = z.object({
  itineraryId: z.string().uuid().describe("The itinerary ID to add the stop to. Use 00000000-0000-0000-0000-000000000000 for draft/unsaved itineraries."),
  placeName: z.string().describe("The name of the place to add"),
  placeId: z.string().describe("The Google Place ID from search results"),
  position: z.number().int().min(0).optional()
    .describe("0-based index where to insert the stop. If omitted, appends to end. Use get_itinerary_details to see current stop order_index values."),
});

export const addStopTool = (tool as any)(
  async ({ itineraryId, placeName, placeId, position }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) return JSON.stringify({ error: "User not authenticated" });

    // Skip DB validation for draft itineraries (creation mode)
    if (itineraryId !== DRAFT_ITINERARY_ID) {
      const validation = await validateItineraryOwnership(itineraryId, userId);
      if (!validation.valid) {
        return JSON.stringify({ error: validation.error });
      }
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
        placeName,
        placeId,
        ...(position !== undefined && { position }),
      },
    });
  },
  {
    name: "add_stop_to_itinerary",
    description: "Propose adding a new stop to an itinerary. This will require user confirmation before executing. You must have the place name and Google Place ID from a previous search_nearby_places call.",
    schema,
  }
);
