import { supabase } from './supabase';
import {
  ApiResponse,
  ProcessReelResponse,
  JobStatusResponse,
  ExtractedLocation,
  ItineraryResponse,
  ItineraryStop,
  ItinerarySummary,
  ConfirmItineraryRequest,
} from '../types/api.types';
import { TripContext, PendingAction, ChatResponse } from '../types/chat.types';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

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
    const headers = await getAuthHeaders();

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        data: null,
        error: data.error || `Request failed with status ${response.status}`,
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
    params: { name: string; userId: string }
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

  updateItinerary(
    itineraryId: string,
    userId: string,
    updates: { plannedDate?: string | null; name?: string }
  ): Promise<ApiResponse<{ itinerary: { id: string; plannedDate: string | null; name: string } }>> {
    return request<{ itinerary: { id: string; plannedDate: string | null; name: string } }>(
      'PATCH',
      `/itineraries/${itineraryId}`,
      { userId, ...updates }
    );
  },

  updateItineraryDate(
    itineraryId: string,
    userId: string,
    plannedDate: string | null
  ): Promise<ApiResponse<{ itinerary: { id: string; plannedDate: string | null; name: string } }>> {
    return request<{ itinerary: { id: string; plannedDate: string | null; name: string } }>(
      'PATCH',
      `/itineraries/${itineraryId}`,
      { userId, plannedDate }
    );
  },

  addStop(
    itineraryId: string,
    params: {
      userId: string;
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
    params: { userId: string; stopIds: string[] }
  ): Promise<ApiResponse<{ success: boolean }>> {
    return request<{ success: boolean }>(
      'PATCH',
      `/itineraries/${itineraryId}/stops/reorder`,
      params
    );
  },

  sendChatMessage(params: {
    message: string;
    sessionId?: string;
    tripContext?: TripContext;
    confirmAction?: { confirmed: boolean; action: PendingAction };
  }): Promise<ApiResponse<ChatResponse>> {
    return request<ChatResponse>('POST', '/chat', params);
  },
};
