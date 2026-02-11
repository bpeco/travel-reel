import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { validateItineraryOwnership, validateStopInItinerary } from "../../services/itinerary.service";
import { mutationRateLimiter } from "../rate-limiter";

const DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000";

const schema = z.object({
  itineraryId: z.string().uuid().describe("The itinerary ID containing the stop. Use 00000000-0000-0000-0000-000000000000 for draft/unsaved itineraries."),
  stopId: z.string().uuid().describe("The stop ID to remove. Use 00000000-0000-0000-0000-000000000000 for draft itineraries (client matches by name)."),
  stopName: z.string().describe("The name of the stop being removed (for display)"),
});

export const removeStopTool = (tool as any)(
  async ({ itineraryId, stopId, stopName }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) {
      console.error("[remove-stop tool] No userId in config", { configurable: config?.configurable });
      return JSON.stringify({ error: "User not authenticated" });
    }

    const rateResult = mutationRateLimiter.check(userId);
    if (!rateResult.allowed) {
      console.warn("[remove-stop tool] Rate limited", { userId });
      return JSON.stringify({ error: "Too many actions. Please wait a moment before making more changes." });
    }

    // Skip DB validation for draft itineraries (creation mode)
    if (itineraryId !== DRAFT_ITINERARY_ID) {
      const itinValidation = await validateItineraryOwnership(itineraryId, userId);
      if (!itinValidation.valid) {
        console.error("[remove-stop tool] Ownership validation failed", { itineraryId, userId, error: itinValidation.error });
        return JSON.stringify({ error: itinValidation.error });
      }

      const stopValidation = await validateStopInItinerary(stopId, itineraryId);
      if (!stopValidation.valid) {
        console.error("[remove-stop tool] Stop validation failed", { stopId, itineraryId, error: stopValidation.error });
        return JSON.stringify({ error: stopValidation.error });
      }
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
