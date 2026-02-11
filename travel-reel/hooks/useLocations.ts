import { useState, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from './useAuth';
import { api } from '../services/api';

export interface LocationExtractionWithLocation {
  id: string;
  rawText: string;
  userConfirmed: boolean;
  userRemoved: boolean;
  dayNumber?: number;
  suggestedDays?: number;
  highlights?: string[];
  resolvedLocation?: {
    locationId: string;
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
  confirmAll: (reelId: string, tripId: string) => Promise<{ error: string | null; confirmedLocations?: LocationExtractionWithLocation[] }>;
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
          day_number,
          suggested_days,
          highlights,
          locations:resolved_location_id (
            id,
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
        dayNumber: row.day_number ?? undefined,
        suggestedDays: row.suggested_days ?? undefined,
        highlights: row.highlights ?? undefined,
        resolvedLocation: row.locations
          ? {
              locationId: row.locations.id,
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
    async (reelId: string, _tripId: string): Promise<{ error: string | null; confirmedLocations?: LocationExtractionWithLocation[] }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        // 1. Fetch full extractions with location joins from DB (avoids stale state)
        const { data: fullExtractions, error: fetchError } = await supabase
          .from('location_extractions')
          .select(`
            id,
            raw_text,
            user_confirmed,
            user_removed,
            day_number,
            suggested_days,
            highlights,
            locations:resolved_location_id (
              id, name, lat, lng, google_place_id, category, city, country
            )
          `)
          .eq('reel_id', reelId);

        if (fetchError) throw fetchError;

        // 2. Confirm unconfirmed, non-removed extractions
        const idsToConfirm = (fullExtractions || [])
          .filter((ext) => !ext.user_removed && !ext.user_confirmed)
          .map((ext) => ext.id);

        if (idsToConfirm.length > 0) {
          const { error: updateError } = await supabase
            .from('location_extractions')
            .update({ user_confirmed: true })
            .in('id', idsToConfirm);

          if (updateError) throw updateError;
        }

        // 3. Map and return confirmed locations with resolved data
        const confirmed: LocationExtractionWithLocation[] = (fullExtractions || [])
          .filter((row: any) => !row.user_removed && row.locations)
          .map((row: any) => ({
            id: row.id,
            rawText: row.raw_text,
            userConfirmed: true,
            userRemoved: false,
            dayNumber: row.day_number ?? undefined,
            suggestedDays: row.suggested_days ?? undefined,
            highlights: row.highlights ?? undefined,
            resolvedLocation: {
              locationId: row.locations.id,
              name: row.locations.name,
              lat: row.locations.lat,
              lng: row.locations.lng,
              placeId: row.locations.google_place_id,
              category: row.locations.category,
              city: row.locations.city,
              country: row.locations.country,
            },
          }));

        return { error: null, confirmedLocations: confirmed };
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
