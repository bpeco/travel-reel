import { useState, useCallback, useEffect } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../services/supabase';
import { Trip, TripUpdate } from '../types/database.types';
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
  trips: Trip[];
  loading: boolean;
  error: string | null;
  fetchTrips: () => Promise<void>;
  createTrip: (data: TripCreateInput) => Promise<{ data: Trip | null; error: string | null }>;
  updateTrip: (id: string, data: TripUpdate) => Promise<{ error: string | null }>;
  deleteTrip: (id: string) => Promise<{ error: string | null }>;
  uploadCoverImage: (uri: string) => Promise<{ url: string | null; error: string | null }>;
}

export function useTrips(): UseTripsReturn {
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTrips = useCallback(async () => {
    if (!user) {
      setTrips([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('trips')
        .select('*')
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      if (fetchError) {
        setError(fetchError.message);
        setTrips([]);
      } else {
        setTrips(data || []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error fetching trips');
      setTrips([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  const createTrip = useCallback(
    async (data: TripCreateInput): Promise<{ data: Trip | null; error: string | null }> => {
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

        // Update local state with the new trip at the beginning (newest first)
        setTrips((prev) => [newTrip, ...prev]);
        return { data: newTrip, error: null };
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
    loading,
    error,
    fetchTrips,
    createTrip,
    updateTrip,
    deleteTrip,
    uploadCoverImage,
  };
}
