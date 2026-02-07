import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { validateItineraryOwnership, validateStopInItinerary } from "../../services/itinerary.service";

const schema = z.object({
  itineraryId: z.string().uuid().describe("The itinerary ID containing the stop"),
  stopId: z.string().uuid().describe("The stop ID to remove"),
  stopName: z.string().describe("The name of the stop being removed (for display)"),
});

export const removeStopTool = (tool as any)(
  async ({ itineraryId, stopId, stopName }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) return JSON.stringify({ error: "User not authenticated" });

    // Validate itinerary exists and belongs to user
    const itinValidation = await validateItineraryOwnership(itineraryId, userId);
    if (!itinValidation.valid) {
      return JSON.stringify({ error: itinValidation.error });
    }

    // Validate the stop exists in this itinerary
    const stopValidation = await validateStopInItinerary(stopId, itineraryId);
    if (!stopValidation.valid) {
      return JSON.stringify({ error: stopValidation.error });
    }

    // Return a pending action marker - the route handler will intercept this
    return JSON.stringify({
      __pending_action__: true,
      type: "remove_stop",
      description: `Remove "${stopName}" from the itinerary`,
      params: {
        itineraryId,
        stopId,
        stopName,
      },
    });
  },
  {
    name: "remove_stop_from_itinerary",
    description: "Propose removing a stop from an itinerary. This will require user confirmation before executing. Use get_itinerary_details first to find the stop ID.",
    schema,
  }
);
