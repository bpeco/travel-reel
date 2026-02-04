import { useState, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from './useAuth';
import { api } from '../services/api';

export interface LocationExtractionWithLocation {
  id: string;
  rawText: string;
  userConfirmed: boolean;
  userRemoved: boolean;
  resolvedLocation?: {
    name: string;
    lat: number;
    lng: number;
    placeId: string;
    category: string;
    city?: string;
    country?: string;
  };
}

interface UseLocationsReturn {
  locations: LocationExtractionWithLocation[];
  loading: boolean;
  error: string | null;
  fetchLocations: (reelId: string) => Promise<void>;
  confirmLocation: (extractionId: string) => Promise<{ error: string | null }>;
  removeLocation: (extractionId: string) => Promise<{ error: string | null }>;
  undoRemove: (extractionId: string) => Promise<{ error: string | null }>;
  addLocation: (name: string, reelId: string) => Promise<{ error: string | null }>;
  confirmAll: (reelId: string, tripId: string) => Promise<{ error: string | null; itineraryId?: string }>;
}

export function useLocations(): UseLocationsReturn {
  const { user } = useAuth();
  const [locations, setLocations] = useState<LocationExtractionWithLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLocations = useCallback(async (reelId: string) => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('location_extractions')
        .select(`
          id,
          raw_text,
          user_confirmed,
          user_removed,
          locations:resolved_location_id (
            name,
            lat,
            lng,
            google_place_id,
            category,
            city,
            country
          )
        `)
        .eq('reel_id', reelId);

      if (fetchError) throw fetchError;

      const mapped: LocationExtractionWithLocation[] = (data || []).map((row: any) => ({
        id: row.id,
        rawText: row.raw_text,
        userConfirmed: row.user_confirmed ?? false,
        userRemoved: row.user_removed ?? false,
        resolvedLocation: row.locations
          ? {
              name: row.locations.name,
              lat: row.locations.lat,
              lng: row.locations.lng,
              placeId: row.locations.google_place_id,
              category: row.locations.category,
              city: row.locations.city,
              country: row.locations.country,
            }
          : undefined,
      }));

      setLocations(mapped);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch locations';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const confirmLocation = useCallback(
    async (extractionId: string): Promise<{ error: string | null }> => {
      try {
        const { error: updateError } = await supabase
          .from('location_extractions')
          .update({ user_confirmed: true })
          .eq('id', extractionId);

        if (updateError) throw updateError;

        setLocations((prev) =>
          prev.map((loc) =>
            loc.id === extractionId ? { ...loc, userConfirmed: true } : loc
          )
        );

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to confirm location';
        return { error: message };
      }
    },
    []
  );

  const removeLocation = useCallback(
    async (extractionId: string): Promise<{ error: string | null }> => {
      try {
        const { error: updateError } = await supabase
          .from('location_extractions')
          .update({ user_removed: true })
          .eq('id', extractionId);

        if (updateError) throw updateError;

        setLocations((prev) =>
          prev.map((loc) =>
            loc.id === extractionId ? { ...loc, userRemoved: true } : loc
          )
        );

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to remove location';
        return { error: message };
      }
    },
    []
  );

  const undoRemove = useCallback(
    async (extractionId: string): Promise<{ error: string | null }> => {
      try {
        const { error: updateError } = await supabase
          .from('location_extractions')
          .update({ user_removed: false })
          .eq('id', extractionId);

        if (updateError) throw updateError;

        setLocations((prev) =>
          prev.map((loc) =>
            loc.id === extractionId ? { ...loc, userRemoved: false } : loc
          )
        );

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to undo remove';
        return { error: message };
      }
    },
    []
  );

  const addLocation = useCallback(
    async (name: string, reelId: string): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.addLocation(reelId, { name, userId: user.id });

        if (response.error || !response.data) {
          throw new Error(response.error || 'Failed to add location');
        }

        // Re-fetch locations to get the updated list
        await fetchLocations(reelId);

        return { error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to add location';
        return { error: message };
      }
    },
    [user, fetchLocations]
  );

  const confirmAll = useCallback(
    async (reelId: string, tripId: string): Promise<{ error: string | null; itineraryId?: string }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        // 1. Fetch fresh extractions from DB to avoid React state race condition
        const { data: extractions, error: fetchError } = await supabase
          .from('location_extractions')
          .select('id, user_confirmed, user_removed')
          .eq('reel_id', reelId);

        if (fetchError) throw fetchError;

        const idsToConfirm = (extractions || [])
          .filter((ext) => !ext.user_removed && !ext.user_confirmed)
          .map((ext) => ext.id);

        if (idsToConfirm.length > 0) {
          const { error: updateError } = await supabase
            .from('location_extractions')
            .update({ user_confirmed: true })
            .in('id', idsToConfirm);

          if (updateError) throw updateError;
        }

        // 2. Create optimized itinerary via backend
        const response = await api.createItinerary({
          reelId,
          tripId,
          userId: user.id,
        });

        if (response.error || !response.data) {
          throw new Error(response.error || 'Failed to create itinerary');
        }

        return { error: null, itineraryId: response.data.itinerary.id };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to confirm all locations';
        return { error: message };
      }
    },
    [user]
  );

  return {
    locations,
    loading,
    error,
    fetchLocations,
    confirmLocation,
    removeLocation,
    undoRemove,
    addLocation,
    confirmAll,
  };
}
