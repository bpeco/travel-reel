import { useState, useCallback } from 'react';
import { useAuth } from './useAuth';
import { api } from '../services/api';
import { ItineraryResponse, ItineraryStop, ItineraryDay } from '../types/api.types';

interface AddStopParams {
  dayId: string;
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
  silentRefetch: (itineraryId: string) => Promise<void>;
  addStop: (itineraryId: string, params: AddStopParams) => Promise<{ stop: ItineraryStop | null; error: string | null }>;
  removeStop: (itineraryId: string, stopId: string) => Promise<{ error: string | null }>;
  reorderStops: (itineraryId: string, dayId: string, stopIds: string[]) => Promise<{ error: string | null }>;
  addDay: (itineraryId: string, name?: string | null, plannedDate?: string | null) => Promise<{ day: ItineraryDay | null; error: string | null }>;
  removeDay: (itineraryId: string, dayId: string) => Promise<{ error: string | null }>;
  updateDay: (itineraryId: string, dayId: string, updates: { name?: string | null; plannedDate?: string | null }) => Promise<{ error: string | null }>;
  reorderDays: (itineraryId: string, dayIds: string[]) => Promise<{ error: string | null }>;
  moveStop: (itineraryId: string, stopId: string, targetDayId: string, targetOrderIndex?: number) => Promise<{ error: string | null }>;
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

  const silentRefetch = useCallback(
    async (itineraryId: string) => {
      if (!user) return;
      try {
        const response = await api.getItinerary(itineraryId, user.id);
        if (!response.error && response.data) {
          setItinerary(response.data.itinerary);
        }
      } catch {
        // Silently fail — data will be consistent on next full fetch
      }
    },
    [user]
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

        // Optimistically update local state — add stop to the correct day
        setItinerary((prev) => {
          if (!prev) return prev;
          const updatedDays = prev.days.map((day) => {
            if (day.id === params.dayId) {
              return { ...day, stops: [...day.stops, newStop] };
            }
            return day;
          });
          return { ...prev, days: updatedDays };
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

        // Optimistically update local state: remove stop from its day and reindex
        setItinerary((prev) => {
          if (!prev) return prev;
          const updatedDays = prev.days.map((day) => {
            const filtered = day.stops.filter((s) => s.id !== stopId);
            if (filtered.length === day.stops.length) return day; // stop not in this day
            return {
              ...day,
              stops: filtered.map((s, i) => ({ ...s, orderIndex: i })),
            };
          });
          return { ...prev, days: updatedDays };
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
    async (itineraryId: string, dayId: string, stopIds: string[]): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        // Optimistically update local state first
        setItinerary((prev) => {
          if (!prev) return prev;
          const updatedDays = prev.days.map((day) => {
            if (day.id !== dayId) return day;
            const stopMap = new Map(day.stops.map((s) => [s.id, s]));
            const reordered = stopIds
              .map((id, i) => {
                const stop = stopMap.get(id);
                if (!stop) return null;
                return { ...stop, orderIndex: i };
              })
              .filter((s): s is ItineraryStop => s !== null);
            return { ...day, stops: reordered };
          });
          return { ...prev, days: updatedDays };
        });

        const response = await api.reorderStops(itineraryId, {
          userId: user.id,
          dayId,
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

  const addDay = useCallback(
    async (itineraryId: string, name?: string | null, plannedDate?: string | null): Promise<{ day: ItineraryDay | null; error: string | null }> => {
      if (!user) {
        return { day: null, error: 'User not authenticated' };
      }

      try {
        const response = await api.addDay(itineraryId, {
          userId: user.id,
          name,
          plannedDate,
        });

        if (response.error || !response.data) {
          return { day: null, error: response.error || 'Failed to add day' };
        }

        const newDay = response.data.day;

        setItinerary((prev) => {
          if (!prev) return prev;
          return { ...prev, days: [...prev.days, newDay] };
        });

        return { day: newDay, error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to add day';
        return { day: null, error: message };
      }
    },
    [user]
  );

  const removeDay = useCallback(
    async (itineraryId: string, dayId: string): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.removeDay(itineraryId, dayId, user.id);

        if (response.error) {
          return { error: response.error };
        }

        setItinerary((prev) => {
          if (!prev) return prev;
          const filtered = prev.days.filter((d) => d.id !== dayId);
          // Renumber remaining days
          const renumbered = filtered.map((d, i) => ({ ...d, dayNumber: i + 1 }));
          return { ...prev, days: renumbered };
        });

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to remove day';
        return { error: message };
      }
    },
    [user]
  );

  const updateDay = useCallback(
    async (itineraryId: string, dayId: string, updates: { name?: string | null; plannedDate?: string | null }): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.updateDay(itineraryId, dayId, {
          userId: user.id,
          ...updates,
        });

        if (response.error || !response.data) {
          return { error: response.error || 'Failed to update day' };
        }

        const updatedDay = response.data.day;

        setItinerary((prev) => {
          if (!prev) return prev;
          const updatedDays = prev.days.map((d) =>
            d.id === dayId ? { ...d, name: updatedDay.name, plannedDate: updatedDay.plannedDate } : d
          );
          return { ...prev, days: updatedDays };
        });

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to update day';
        return { error: message };
      }
    },
    [user]
  );

  const reorderDays = useCallback(
    async (itineraryId: string, dayIds: string[]): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        // Optimistic update
        setItinerary((prev) => {
          if (!prev) return prev;
          const dayMap = new Map(prev.days.map((d) => [d.id, d]));
          const reordered = dayIds
            .map((id, i) => {
              const day = dayMap.get(id);
              if (!day) return null;
              return { ...day, dayNumber: i + 1 };
            })
            .filter((d): d is ItineraryDay => d !== null);
          return { ...prev, days: reordered };
        });

        const response = await api.reorderDays(itineraryId, {
          userId: user.id,
          dayIds,
        });

        if (response.error) {
          await fetchItinerary(itineraryId);
          return { error: response.error };
        }

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to reorder days';
        return { error: message };
      }
    },
    [user, fetchItinerary]
  );

  const moveStop = useCallback(
    async (itineraryId: string, stopId: string, targetDayId: string, targetOrderIndex?: number): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.moveStop(itineraryId, stopId, {
          userId: user.id,
          targetDayId,
          targetOrderIndex,
        });

        if (response.error) {
          return { error: response.error };
        }

        // Re-fetch to get accurate state after cross-day move
        await fetchItinerary(itineraryId);

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to move stop';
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
    silentRefetch,
    addStop,
    removeStop,
    reorderStops,
    addDay,
    removeDay,
    updateDay,
    reorderDays,
    moveStop,
  };
}
