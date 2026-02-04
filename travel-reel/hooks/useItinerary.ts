import { useState, useCallback } from 'react';
import { useAuth } from './useAuth';
import { api } from '../services/api';
import { supabase } from '../services/supabase';
import { ItineraryResponse } from '../types/api.types';

interface UseItineraryReturn {
  itinerary: ItineraryResponse | null;
  loading: boolean;
  error: string | null;
  fetchItinerary: (itineraryId: string) => Promise<void>;
  confirmItinerary: (itineraryId: string, uncheckedStopIds: string[]) => Promise<{ error: string | null }>;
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

  return {
    itinerary,
    loading,
    error,
    fetchItinerary,
    confirmItinerary,
  };
}
