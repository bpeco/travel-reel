import { supabase } from './supabase';
import {
  ApiResponse,
  ProcessReelResponse,
  JobStatusResponse,
  ExtractedLocation,
  ItineraryResponse,
  ItineraryStop,
  ItineraryDay,
  ItinerarySummary,
  ItinerarySummaryWithStops,
  ConfirmItineraryRequest,
  TripPlace,
} from '../types/api.types';
import { TripContext, PendingAction, ChatResponse } from '../types/chat.types';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

async function getAuthHeaders(includeContentType: boolean = true): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {};

  // Only set Content-Type when sending a body (fixes Fastify parse error on DELETE)
  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }

  if (session?.access_token) {
    headers['Authorization'] = `Bearer ${session.access_token}`;
  }

  return headers;
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<ApiResponse<T>> {
  try {
    // Only include Content-Type header when body is present
    const headers = await getAuthHeaders(body !== undefined);

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        data: null,
        error: data.error || data.detail || `Request failed with status ${response.status}`,
        status: response.status,
      };
    }

    return { data: data as T, error: null, status: response.status };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error ? error.message : 'Network request failed',
      status: 0,
    };
  }
}

export const api = {
  processReel(params: {
    url: string;
    tripId: string;
    userId: string;
  }): Promise<ApiResponse<ProcessReelResponse>> {
    return request<ProcessReelResponse>('POST', '/process-reel', params);
  },

  getJobStatus(jobId: string): Promise<ApiResponse<JobStatusResponse>> {
    return request<JobStatusResponse>('GET', `/job/${jobId}`);
  },

  addLocation(
    reelId: string,
    params: { name: string; userId: string; tripId: string }
  ): Promise<ApiResponse<{ location: ExtractedLocation }>> {
    return request<{ location: ExtractedLocation }>(
      'POST',
      `/reels/${reelId}/locations`,
      params
    );
  },

  createItinerary(params: {
    reelId: string;
    tripId: string;
    userId: string;
  }): Promise<ApiResponse<{ itinerary: ItineraryResponse }>> {
    return request<{ itinerary: ItineraryResponse }>(
      'POST',
      '/itineraries',
      params
    );
  },

  confirmNewItinerary(
    params: ConfirmItineraryRequest
  ): Promise<ApiResponse<{ itinerary: ItineraryResponse }>> {
    return request<{ itinerary: ItineraryResponse }>(
      'POST',
      '/itineraries/confirm',
      params
    );
  },

  getItinerary(
    itineraryId: string,
    userId: string
  ): Promise<ApiResponse<{ itinerary: ItineraryResponse }>> {
    return request<{ itinerary: ItineraryResponse }>(
      'GET',
      `/itineraries/${itineraryId}?userId=${userId}`
    );
  },

  getItinerariesForTrip(
    tripId: string,
    userId: string
  ): Promise<ApiResponse<{ itineraries: ItinerarySummary[] }>> {
    return request<{ itineraries: ItinerarySummary[] }>(
      'GET',
      `/itineraries?tripId=${tripId}&userId=${userId}`
    );
  },

  getItinerariesWithStops(
    tripId: string,
    userId: string
  ): Promise<ApiResponse<{ itineraries: ItinerarySummaryWithStops[] }>> {
    return request<{ itineraries: ItinerarySummaryWithStops[] }>(
      'GET',
      `/itineraries?tripId=${tripId}&userId=${userId}&includeStops=true`
    );
  },

  updateItinerary(
    itineraryId: string,
    userId: string,
    updates: { name?: string }
  ): Promise<ApiResponse<{ itinerary: { id: string; name: string } }>> {
    return request<{ itinerary: { id: string; name: string } }>(
      'PATCH',
      `/itineraries/${itineraryId}`,
      { userId, ...updates }
    );
  },

  addStop(
    itineraryId: string,
    params: {
      userId: string;
      dayId: string;
      placeId: string;
      name: string;
      lat: number;
      lng: number;
      category: string;
      city?: string;
      country?: string;
    }
  ): Promise<ApiResponse<{ stop: ItineraryStop }>> {
    return request<{ stop: ItineraryStop }>(
      'POST',
      `/itineraries/${itineraryId}/stops`,
      params
    );
  },

  removeStop(
    itineraryId: string,
    stopId: string,
    userId: string
  ): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>(
      'DELETE',
      `/itineraries/${itineraryId}/stops/${stopId}?userId=${userId}`
    );
  },

  reorderStops(
    itineraryId: string,
    params: { userId: string; dayId: string; stopIds: string[] }
  ): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>(
      'PATCH',
      `/itineraries/${itineraryId}/stops/reorder`,
      params
    );
  },

  // Day management
  addDay(
    itineraryId: string,
    params: { userId: string; name?: string | null; plannedDate?: string | null }
  ): Promise<ApiResponse<{ day: ItineraryDay }>> {
    return request<{ day: ItineraryDay }>(
      'POST',
      `/itineraries/${itineraryId}/days`,
      params
    );
  },

  removeDay(
    itineraryId: string,
    dayId: string,
    userId: string
  ): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>(
      'DELETE',
      `/itineraries/${itineraryId}/days/${dayId}?userId=${userId}`
    );
  },

  updateDay(
    itineraryId: string,
    dayId: string,
    params: { userId: string; name?: string | null; plannedDate?: string | null }
  ): Promise<ApiResponse<{ day: ItineraryDay }>> {
    return request<{ day: ItineraryDay }>(
      'PATCH',
      `/itineraries/${itineraryId}/days/${dayId}`,
      params
    );
  },

  reorderDays(
    itineraryId: string,
    params: { userId: string; dayIds: string[] }
  ): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>(
      'PATCH',
      `/itineraries/${itineraryId}/days/reorder`,
      params
    );
  },

  moveStop(
    itineraryId: string,
    stopId: string,
    params: { userId: string; targetDayId: string; targetOrderIndex?: number }
  ): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>(
      'PATCH',
      `/itineraries/${itineraryId}/stops/${stopId}/move`,
      params
    );
  },

  sendChatMessage(params: {
    message: string;
    sessionId?: string;
    tripContext?: TripContext;
    confirmActions?: { confirmed: boolean; actions: PendingAction[] };
  }): Promise<ApiResponse<ChatResponse>> {
    return request<ChatResponse>('POST', '/chat', params);
  },

  getTripPlaces(
    tripId: string,
    userId: string,
    category?: string
  ): Promise<ApiResponse<{ places: TripPlace[] }>> {
    const categoryParam = category ? `&category=${category}` : '';
    return request<{ places: TripPlace[] }>(
      'GET',
      `/trips/${tripId}/places?userId=${userId}${categoryParam}`
    );
  },

  saveTripPlaces(
    tripId: string,
    params: {
      userId: string;
      reelId?: string;
      places: Array<{
        locationId: string;
        category: string;
        creatorTip?: string;
      }>;
    }
  ): Promise<ApiResponse<{ places: TripPlace[] }>> {
    return request<{ places: TripPlace[] }>(
      'POST',
      `/trips/${tripId}/places`,
      params
    );
  },

  deleteTripPlace(
    tripId: string,
    placeId: string,
    userId: string
  ): Promise<ApiResponse<void>> {
    return request<void>(
      'DELETE',
      `/trips/${tripId}/places/${placeId}?userId=${userId}`
    );
  },

  exchangeAppleToken(authorizationCode: string): Promise<ApiResponse<void>> {
    return request<void>('POST', '/auth/apple-token', { authorizationCode });
  },

  deleteAccount(): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>('DELETE', '/account');
  },
};
