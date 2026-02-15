import { useState, useCallback } from 'react';
import { api } from '../services/api';
import { TripPlace } from '../types/api.types';
import { useAuth } from './useAuth';
import { AppCategory } from '../utils/categories';

interface UseTripPlacesReturn {
  places: TripPlace[];
  loading: boolean;
  error: string | null;
  fetchPlaces: (tripId: string, category?: AppCategory) => Promise<void>;
  deletePlace: (tripId: string, placeId: string) => Promise<{ error: string | null }>;
}

function mapBackendPlaceToFrontend(backendPlace: any): TripPlace {
  return {
    id: backendPlace.id,
    tripId: backendPlace.trip_id,
    locationId: backendPlace.location_id,
    category: backendPlace.category,
    creatorTip: backendPlace.creator_tip,
    source: backendPlace.source,
    reelId: backendPlace.reel_id,
    createdAt: backendPlace.created_at,
    location: {
      name: backendPlace.location.name,
      lat: backendPlace.location.lat,
      lng: backendPlace.location.lng,
      placeId: backendPlace.location.google_place_id,
      category: backendPlace.location.category,
      city: backendPlace.location.city,
      country: backendPlace.location.country,
      photoUrl: backendPlace.location.photo_url,
      rating: backendPlace.location.rating,
      priceLevel: backendPlace.location.price_level,
    },
  };
}

export function useTripPlaces(): UseTripPlacesReturn {
  const { user } = useAuth();
  const [places, setPlaces] = useState<TripPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPlaces = useCallback(
    async (tripId: string, category?: AppCategory) => {
      if (!user) {
        setError('User not authenticated');
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const response = await api.getTripPlaces(tripId, user.id, category);
        if (response.error) {
          setError(response.error);
          setPlaces([]);
        } else if (response.data) {
          const mappedPlaces = response.data.places.map(mapBackendPlaceToFrontend);
          setPlaces(mappedPlaces);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to fetch places');
        setPlaces([]);
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  const deletePlace = useCallback(
    async (tripId: string, placeId: string): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const response = await api.deleteTripPlace(tripId, placeId, user.id);
        if (response.error) {
          return { error: response.error };
        }

        setPlaces((prev) => prev.filter((p) => p.id !== placeId));
        return { error: null };
      } catch (e) {
        const errorMessage = e instanceof Error ? e.message : 'Failed to delete place';
        return { error: errorMessage };
      }
    },
    [user]
  );

  return {
    places,
    loading,
    error,
    fetchPlaces,
    deletePlace,
  };
}
