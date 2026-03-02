export type ActionType = 'add_stop' | 'remove_stop' | 'create_itinerary' | 'move_stop';
export type ActionState = 'pending' | 'confirmed' | 'cancelled';

export interface PendingAction {
  type: ActionType;
  description: string;
  params: {
    itineraryId: string;
    placeName?: string;
    placeId?: string;
    position?: number;  // 0-based insertion index within the day for add_stop
    dayNumber?: number;  // Day number for multi-day itineraries (1, 2, 3...)
    locationId?: string; // Supabase UUID from locations table
    lat?: number;
    lng?: number;
    category?: string;
    city?: string;
    country?: string;
    stopId?: string;
    stopName?: string;
    fromDayNumber?: number;
    toDayNumber?: number;
  };
}

export interface TripContext {
  tripId: string;
  tripName?: string;
  itineraryId?: string;
  itineraryName?: string;
  stopsContext?: string;
  isCreationMode?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  pendingActions?: PendingAction[];
  actionState?: ActionState;
  timestamp: Date;
}

export interface ChatResponse {
  response: string;
  sessionId: string;
  pendingActions?: PendingAction[];
}
