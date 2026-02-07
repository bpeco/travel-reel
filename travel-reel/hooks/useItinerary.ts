import { useState, useCallback } from 'react';
import { useAuth } from './useAuth';
import { api } from '../services/api';
import { supabase } from '../services/supabase';
import { ItineraryResponse, ItineraryStop } from '../types/api.types';

interface AddStopParams {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  category: string;
  city?: string;
  country?: string;
}

interface UseItineraryReturn {
  itinerary: ItineraryResponse | null;
  loading: boolean;
  error: string | null;
  fetchItinerary: (itineraryId: string) => Promise<void>;
  confirmItinerary: (itineraryId: string, uncheckedStopIds: string[]) => Promise<{ error: string | null }>;
  addStop: (itineraryId: string, params: AddStopParams) => Promise<{ stop: ItineraryStop | null; error: string | null }>;
  removeStop: (itineraryId: string, stopId: string) => Promise<{ error: string | null }>;
  reorderStops: (itineraryId: string, stopIds: string[]) => Promise<{ error: string | null }>;
}

export function useItinerary(): UseItineraryReturn {
  const { user } = useAuth();
  const [itinerary, setItinerary] = useState<ItineraryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchItinerary = useCallback(
    async (itineraryId: string) => {
      if (!user) {
        setError('User not authenticated');
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const response = await api.getItinerary(itineraryId, user.id);

        if (response.error || !response.data) {
          throw new Error(response.error || 'Failed to fetch itinerary');
        }

        setItinerary(response.data.itinerary);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to fetch itinerary';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  const confirmItinerary = useCallback(
    async (itineraryId: string, uncheckedStopIds: string[]): Promise<{ error: string | null }> => {
      try {
        // Delete unchecked stops
        if (uncheckedStopIds.length > 0) {
          const { error: deleteError } = await supabase
            .from('stops')
            .delete()
            .in('id', uncheckedStopIds);

          if (deleteError) throw deleteError;
        }

        // Update itinerary status to confirmed
        const { error: updateError } = await supabase
          .from('itineraries')
          .update({ status: 'confirmed' })
          .eq('id', itineraryId);

        if (updateError) throw updateError;

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to confirm itinerary';
        return { error: message };
      }
    },
    []
  );

  const addStop = useCallback(
    async (itineraryId: string, params: AddStopParams): Promise<{ stop: ItineraryStop | null; error: string | null }> => {
      if (!user) {
        return { stop: null, error: 'User not authenticated' };
      }

      try {
        const response = await api.addStop(itineraryId, {
          userId: user.id,
          ...params,
        });

        if (response.error || !response.data) {
          return { stop: null, error: response.error || 'Failed to add stop' };
        }

        const newStop = response.data.stop;

        // Optimistically update local state
        setItinerary((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            stops: [...prev.stops, newStop],
          };
        });

        return { stop: newStop, error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to add stop';
        return { stop: null, error: message };
      }
    },
    [user]
  );

  const removeStop = useCallback(
    async (itineraryId: string, stopId: string): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.removeStop(itineraryId, stopId, user.id);

        if (response.error) {
          return { error: response.error };
        }

        // Optimistically update local state: remove stop and reindex
        setItinerary((prev) => {
          if (!prev) return prev;
          const filtered = prev.stops.filter((s) => s.id !== stopId);
          return {
            ...prev,
            stops: filtered.map((s, i) => ({ ...s, orderIndex: i })),
          };
        });

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to remove stop';
        return { error: message };
      }
    },
    [user]
  );

  const reorderStops = useCallback(
    async (itineraryId: string, stopIds: string[]): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        // Optimistically update local state first
        setItinerary((prev) => {
          if (!prev) return prev;
          const stopMap = new Map(prev.stops.map((s) => [s.id, s]));
          const reordered = stopIds
            .map((id, i) => {
              const stop = stopMap.get(id);
              if (!stop) return null;
              return { ...stop, orderIndex: i };
            })
            .filter((s): s is ItineraryStop => s !== null);
          return { ...prev, stops: reordered };
        });

        const response = await api.reorderStops(itineraryId, {
          userId: user.id,
          stopIds,
        });

        if (response.error) {
          // Revert on failure by re-fetching
          await fetchItinerary(itineraryId);
          return { error: response.error };
        }

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to reorder stops';
        return { error: message };
      }
    },
    [user, fetchItinerary]
  );

  return {
    itinerary,
    loading,
    error,
    fetchItinerary,
    confirmItinerary,
    addStop,
    removeStop,
    reorderStops,
  };
}
