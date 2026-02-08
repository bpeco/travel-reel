import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getItinerary } from "../../services/itinerary.service";

const schema = z.object({
  itineraryId: z.string().uuid().describe("The itinerary ID to get details for"),
});

export const getItineraryDetailsTool = (tool as any)(
  async ({ itineraryId }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) return JSON.stringify({ error: "User not authenticated" });

    if (config?.configurable?.isDraftMode) {
      return JSON.stringify({ error: "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools." });
    }

    try {
      const itinerary = await getItinerary(itineraryId, userId);
      return JSON.stringify({ itinerary });
    } catch (error) {
      return JSON.stringify({
        error: error instanceof Error ? error.message : "Failed to get itinerary",
      });
    }
  },
  {
    name: "get_itinerary_details",
    description: "Get the full itinerary with all stops, including location details and distances. Use when the user asks about a specific itinerary's contents.",
    schema,
  }
);
