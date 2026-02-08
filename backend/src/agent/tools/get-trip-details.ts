import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getItinerariesForTrip } from "../../services/itinerary.service";

const schema = z.object({
  tripId: z.string().uuid().describe("The trip ID to get details for"),
});

export const getTripDetailsTool = (tool as any)(
  async ({ tripId }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) return JSON.stringify({ error: "User not authenticated" });

    if (config?.configurable?.isDraftMode) {
      return JSON.stringify({ error: "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools." });
    }

    try {
      const itineraries = await getItinerariesForTrip(tripId, userId);
      return JSON.stringify({ tripId, itineraries });
    } catch (error) {
      return JSON.stringify({
        error: error instanceof Error ? error.message : "Failed to get trip details",
      });
    }
  },
  {
    name: "get_trip_details",
    description: "Get details and itineraries for a specific trip. Use after identifying the trip ID from get_user_trips.",
    schema,
  }
);
