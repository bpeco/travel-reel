import React, { createContext, useContext, useState, useCallback } from 'react';
import { ItineraryStopLocation } from '../types/api.types';

export interface PendingStop {
  tempId: string;
  orderIndex: number;
  distanceToNextKm: number | null;
  userNotes: string | null;
  location: ItineraryStopLocation;
  locationId: string;
}

export interface PendingItineraryData {
  tripId: string;
  reelId: string;
  itineraryName: string;
  plannedDate: string | null;
  stops: PendingStop[];
}

interface PendingItineraryContextType {
  pending: PendingItineraryData | null;
  setPending: (data: PendingItineraryData) => void;
  clearPending: () => void;
  updateStops: (stops: PendingStop[]) => void;
}

const PendingItineraryContext = createContext<PendingItineraryContextType | null>(null);

export function PendingItineraryProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPendingState] = useState<PendingItineraryData | null>(null);

  const setPending = useCallback((data: PendingItineraryData) => {
    setPendingState(data);
  }, []);

  const clearPending = useCallback(() => {
    setPendingState(null);
  }, []);

  const updateStops = useCallback((stops: PendingStop[]) => {
    setPendingState((prev) => (prev ? { ...prev, stops } : null));
  }, []);

  return (
    <PendingItineraryContext.Provider value={{ pending, setPending, clearPending, updateStops }}>
      {children}
    </PendingItineraryContext.Provider>
  );
}

export function usePendingItinerary(): PendingItineraryContextType {
  const context = useContext(PendingItineraryContext);
  if (!context) {
    throw new Error('usePendingItinerary must be used within a PendingItineraryProvider');
  }
  return context;
}
