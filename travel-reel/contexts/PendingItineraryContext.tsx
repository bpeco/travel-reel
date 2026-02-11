import React, { createContext, useContext, useState, useCallback } from 'react';
import { ItineraryStopLocation, ReelType } from '../types/api.types';

export interface PendingStop {
  tempId: string;
  orderIndex: number;
  distanceToNextKm: number | null;
  userNotes: string | null;
  location: ItineraryStopLocation;
  locationId: string;
  // Destination-guide extra metadata
  suggestedDays?: number;
  highlights?: string[];
}

export interface PendingDay {
  dayNumber: number;
  name: string | null;
  plannedDate: string | null;
  stops: PendingStop[];
}

export interface PendingReelData {
  reelType: ReelType;
  tripId: string;
  reelId: string;
  tripName: string;
  itineraryName: string;
  days: PendingDay[]; // ALWAYS array, 1 element for single-day
}

interface PendingItineraryContextType {
  pendingReel: PendingReelData | null;
  setPendingReel: (data: PendingReelData) => void;
  clearPending: () => void;
  updateDayStops: (dayNumber: number, stops: PendingStop[]) => void;
}

const PendingItineraryContext = createContext<PendingItineraryContextType | null>(null);

export function PendingItineraryProvider({ children }: { children: React.ReactNode }) {
  const [pendingReel, setPendingReelState] = useState<PendingReelData | null>(null);

  const setPendingReel = useCallback((data: PendingReelData) => {
    setPendingReelState(data);
  }, []);

  const clearPending = useCallback(() => {
    setPendingReelState(null);
  }, []);

  const updateDayStops = useCallback((dayNumber: number, stops: PendingStop[]) => {
    setPendingReelState((prev) => {
      if (!prev) return prev;
      const updatedDays = prev.days.map((day) =>
        day.dayNumber === dayNumber ? { ...day, stops } : day
      );
      return { ...prev, days: updatedDays };
    });
  }, []);

  return (
    <PendingItineraryContext.Provider
      value={{
        pendingReel,
        setPendingReel,
        clearPending,
        updateDayStops,
      }}
    >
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
