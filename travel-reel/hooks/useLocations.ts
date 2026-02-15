import { useState, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from './useAuth';
import { api } from '../services/api';

export interface LocationExtractionWithLocation {
  id: string;
  rawText: string;
  selected: boolean;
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
  fetchLocations: (reelId: string) => Promise<LocationExtractionWithLocation[]>;
  toggleLocation: (extractionId: string) => void;
  addLocation: (name: string, reelId: string, tripId: string) => Promise<{ error: string | null }>;
  getSelectedLocations: () => LocationExtractionWithLocation[];
}

export function useLocations(): UseLocationsReturn {
  const { user } = useAuth();
  const [locations, setLocations] = useState<LocationExtractionWithLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLocations = useCallback(async (reelId: string): Promise<LocationExtractionWithLocation[]> => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('reel_locations')
        .select(`
          id,
          raw_text,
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
        selected: !!row.locations,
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
      return mapped;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch locations';
      setError(message);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const toggleLocation = useCallback(
    (extractionId: string) => {
      setLocations((prev) =>
        prev.map((loc) =>
          loc.id === extractionId ? { ...loc, selected: !loc.selected } : loc
        )
      );
    },
    []
  );

  const addLocation = useCallback(
    async (name: string, reelId: string, tripId: string): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.addLocation(reelId, { name, userId: user.id, tripId });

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

  const getSelectedLocations = useCallback(
    (): LocationExtractionWithLocation[] => {
      return locations.filter((loc) => loc.selected && loc.resolvedLocation);
    },
    [locations]
  );

  return {
    locations,
    loading,
    error,
    fetchLocations,
    toggleLocation,
    addLocation,
    getSelectedLocations,
  };
}
