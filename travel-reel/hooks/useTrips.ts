import { useState, useCallback, useEffect, useRef } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { usePostHog } from 'posthog-react-native';
import { supabase } from '../services/supabase';
import { Trip, TripUpdate, TripWithCounts } from '../types/database.types';
import { useAuth } from './useAuth';

// Input type for creating a trip (user_id is added internally by the hook)
export interface TripCreateInput {
  name: string;
  description?: string;
  destination?: string;
  start_date?: string;  // ISO date string (YYYY-MM-DD)
  end_date?: string;    // ISO date string (YYYY-MM-DD)
  cover_image?: string; // URL to uploaded image
}

interface UseTripsReturn {
  trips: TripWithCounts[];
  totalPlaces: number;
  totalReels: number;
  loading: boolean;
  error: string | null;
  fetchTrips: () => Promise<void>;
  createTrip: (data: TripCreateInput) => Promise<{ data: TripWithCounts | null; error: string | null }>;
  updateTrip: (id: string, data: TripUpdate) => Promise<{ error: string | null }>;
  deleteTrip: (id: string) => Promise<{ error: string | null }>;
  uploadCoverImage: (uri: string) => Promise<{ url: string | null; error: string | null }>;
}

export function useTrips(): UseTripsReturn {
  const { user } = useAuth();
  const posthog = usePostHog();
  const [trips, setTrips] = useState<TripWithCounts[]>([]);
  const [totalPlaces, setTotalPlaces] = useState(0);
  const [totalReels, setTotalReels] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchInProgressRef = useRef(false);

  const fetchTrips = useCallback(async () => {
    if (!user) {
      setTrips([]);
      setLoading(false);
      return;
    }

    // Guard against concurrent fetches (e.g. useEffect + useFocusEffect firing together)
    if (fetchInProgressRef.current) return;
    fetchInProgressRef.current = true;

    setLoading(true);
    setError(null);

    // 15-second timeout to prevent infinite loading if Supabase hangs
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Request timed out')), 15000)
    );

    try {
      const { data, error: fetchError } = await Promise.race([
        supabase
          .from('trips')
          .select('*, itineraries(count)')
          .is('deleted_at', null)
          .is('itineraries.deleted_at', null)
          .order('created_at', { ascending: false }),
        timeout,
      ]);

      if (fetchError) {
        setError(fetchError.message);
        setTrips([]);
      } else {
        const tripsData = (data || []) as unknown as TripWithCounts[];
        setTrips(tripsData);

        // Fetch total places count across all itineraries
        const itineraryIds: string[] = [];
        for (const trip of tripsData) {
          const { data: itinData } = await supabase
            .from('itineraries')
            .select('id')
            .eq('trip_id', trip.id)
            .is('deleted_at', null);
          if (itinData) {
            itineraryIds.push(...itinData.map((i) => i.id));
          }
        }

        if (itineraryIds.length > 0) {
          const { count } = await supabase
            .from('stops')
            .select('*', { count: 'exact', head: true })
            .in('itinerary_id', itineraryIds)
            .is('deleted_at', null);
          setTotalPlaces(count || 0);
        } else {
          setTotalPlaces(0);
        }

        // Fetch total completed reels count across all trips
        // Reels are linked to trips via trip_reels junction table
        const tripIds = tripsData.map((t) => t.id);
        if (tripIds.length > 0) {
          const { count: reelsCount } = await supabase
            .from('trip_reels')
            .select('*, reels!inner(*)', { count: 'exact', head: true })
            .in('trip_id', tripIds)
            .is('reels.deleted_at', null)
            .eq('reels.processing_status', 'completed');
          setTotalReels(reelsCount || 0);
        } else {
          setTotalReels(0);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error fetching trips');
      setTrips([]);
    } finally {
      setLoading(false);
      fetchInProgressRef.current = false;
    }
  }, [user]);

  const createTrip = useCallback(
    async (data: TripCreateInput): Promise<{ data: TripWithCounts | null; error: string | null }> => {
      if (!user) {
        return { data: null, error: 'User not authenticated' };
      }

      try {
        const { data: newTrip, error: insertError } = await supabase
          .from('trips')
          .insert({
            ...data,
            user_id: user.id,
          })
          .select()
          .single();

        if (insertError) {
          return { data: null, error: insertError.message };
        }

        const tripWithCounts: TripWithCounts = { ...newTrip, itineraries: [{ count: 0 }] };
        // Update local state with the new trip at the beginning (newest first)
        setTrips((prev) => [tripWithCounts, ...prev]);
        posthog?.capture('trip_created', { trip_id: newTrip.id });
        return { data: tripWithCounts, error: null };
      } catch (e) {
        return { data: null, error: e instanceof Error ? e.message : 'Unknown error creating trip' };
      }
    },
    [user]
  );

  const updateTrip = useCallback(
    async (id: string, data: TripUpdate): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        const { error: updateError } = await supabase
          .from('trips')
          .update(data)
          .eq('id', id);

        if (updateError) {
          return { error: updateError.message };
        }

        // Update local state
        setTrips((prev) =>
          prev.map((trip) =>
            trip.id === id ? { ...trip, ...data, updated_at: new Date().toISOString() } : trip
          )
        );
        return { error: null };
      } catch (e) {
        return { error: e instanceof Error ? e.message : 'Unknown error updating trip' };
      }
    },
    [user]
  );

  const deleteTrip = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      if (!user) {
        return { error: 'User not authenticated' };
      }

      try {
        // Soft delete: set deleted_at timestamp
        const { error: deleteError } = await supabase
          .from('trips')
          .update({ deleted_at: new Date().toISOString() })
          .eq('id', id);

        if (deleteError) {
          return { error: deleteError.message };
        }

        // Remove from local state (RLS will also filter it out on next fetch)
        setTrips((prev) => prev.filter((trip) => trip.id !== id));
        return { error: null };
      } catch (e) {
        return { error: e instanceof Error ? e.message : 'Unknown error deleting trip' };
      }
    },
    [user]
  );

  const uploadCoverImage = useCallback(
    async (uri: string): Promise<{ url: string | null; error: string | null }> => {
      if (!user) {
        return { url: null, error: 'User not authenticated' };
      }

      try {
        // Read image as base64 string using string literal encoding
        // (FileSystem.EncodingType.Base64 can be undefined in some Expo versions)
        const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });

        // Generate a unique file name with timestamp
        const timestamp = Date.now();
        const filePath = `${user.id}/${timestamp}.jpg`;

        // Upload to Supabase Storage using decoded ArrayBuffer
        const { error: uploadError } = await supabase.storage
          .from('trip-covers')
          .upload(filePath, decode(base64), {
            contentType: 'image/jpeg',
            upsert: false,
          });

        if (uploadError) {
          return { url: null, error: uploadError.message };
        }

        // Get public URL
        const { data: publicUrlData } = supabase.storage
          .from('trip-covers')
          .getPublicUrl(filePath);

        return { url: publicUrlData.publicUrl, error: null };
      } catch (e) {
        return { url: null, error: e instanceof Error ? e.message : 'Unknown error uploading image' };
      }
    },
    [user]
  );

  // Fetch trips when user changes
  useEffect(() => {
    fetchTrips();
  }, [fetchTrips]);

  return {
    trips,
    totalPlaces,
    totalReels,
    loading,
    error,
    fetchTrips,
    createTrip,
    updateTrip,
    deleteTrip,
    uploadCoverImage,
  };
}
