import { z } from 'zod';

// Action types the agent can propose (requiring user confirmation)
export type ActionType = 'add_stop' | 'remove_stop';

export interface PendingAction {
  type: ActionType;
  description: string;
  params: {
    itineraryId: string;
    // For add_stop
    dayId?: string;     // Target day (defaults to first day if not set)
    placeName?: string;
    placeId?: string;
    position?: number;  // 0-based insertion index for add_stop
    locationId?: string; // Supabase UUID from locations table
    lat?: number;
    lng?: number;
    category?: string;
    city?: string;
    country?: string;
    // For remove_stop
    stopId?: string;
    stopName?: string;
  };
}

// Zod schema for incoming chat request validation
export const ChatRequestSchema = z.object({
  message: z.string().min(1, 'Message is required').max(2000, 'Message too long'),
  sessionId: z.string().uuid().optional(),
  tripContext: z
    .object({
      tripId: z.string().uuid(),
      tripName: z.string().optional(),
      itineraryId: z.string().uuid().optional(),
      itineraryName: z.string().optional(),
      stopsContext: z.string().max(5000).optional(),
      isCreationMode: z.boolean().optional(),
    })
    .optional(),
  confirmAction: z
    .object({
      confirmed: z.boolean(),
      action: z.object({
        type: z.enum(['add_stop', 'remove_stop']),
        description: z.string(),
        params: z.object({
          itineraryId: z.string().uuid(),
          dayId: z.string().uuid().optional(),
          placeName: z.string().optional(),
          placeId: z.string().optional(),
          position: z.number().int().min(0).optional(),
          locationId: z.string().uuid().optional(),
          lat: z.number().optional(),
          lng: z.number().optional(),
          category: z.string().optional(),
          city: z.string().optional(),
          country: z.string().optional(),
          stopId: z.string().uuid().optional(),
          stopName: z.string().optional(),
        }),
      }),
    })
    .optional(),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export interface ChatResponse {
  response: string;
  sessionId: string;
  pendingAction?: PendingAction;
}
