import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "../../config/env";

let _supabase: ReturnType<typeof createClient> | null = null;
function getSupabase() {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

const schema = z.object({});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const getUserTripsTool = (tool as any)(
  async (_input: z.infer<typeof schema>, config: any) => {
    const userId = config?.configurable?.userId;
    if (!userId) return JSON.stringify({ error: "User not authenticated" });

    if (config?.configurable?.isDraftMode) {
      return JSON.stringify({ error: "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools." });
    }

    const { data: trips, error } = await getSupabase()
      .from("trips")
      .select("id, name, description, destination, created_at")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });

    if (error) return JSON.stringify({ error: error.message });

    // Get itinerary counts for each trip
    const tripsWithCounts = await Promise.all(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (trips || []).map(async (trip: any) => {
        const { count } = await getSupabase()
          .from("itineraries")
          .select("id", { count: "exact", head: true })
          .eq("trip_id", trip.id)
          .is("deleted_at", null);

        return {
          id: trip.id,
          name: trip.name,
          description: trip.description,
          destination: trip.destination,
          itineraryCount: count || 0,
          createdAt: trip.created_at,
        };
      })
    );

    return JSON.stringify({ trips: tripsWithCounts });
  },
  {
    name: "get_user_trips",
    description: "Get all trips for the current user, including itinerary counts. Use this when the user asks about their trips.",
    schema,
  }
);

export function resetGetUserTripsClient(): void {
  _supabase = null;
}
