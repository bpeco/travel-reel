import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { searchPlaces } from "../../services/places.service";
import { searchPlacesRateLimiter } from "../rate-limiter";

const schema = z.object({
  query: z.string().describe("Search query, e.g. 'restaurants near the Duomo Florence' or 'best coffee shops in Tokyo'"),
  maxResults: z.number().min(1).max(5).default(5).describe("Maximum number of results to return (1-5)"),
});

export const searchNearbyPlacesTool = (tool as any)(
  async ({ query, maxResults }: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (userId) {
      const rateResult = searchPlacesRateLimiter.check(userId);
      if (!rateResult.allowed) {
        return JSON.stringify({ error: "Too many place searches. Please wait a moment before searching again." });
      }
    }

    try {
      const results = await searchPlaces(query, maxResults);
      if (results.length === 0) {
        return JSON.stringify({ message: "No places found for that query. Try a different search term." });
      }
      return JSON.stringify({ places: results });
    } catch (error) {
      return JSON.stringify({
        error: error instanceof Error ? error.message : "Failed to search places",
      });
    }
  },
  {
    name: "search_nearby_places",
    description: "Search for places using Google Places API. Use this to find restaurants, attractions, hotels, etc. Always use this tool instead of guessing place details.",
    schema,
  }
);
