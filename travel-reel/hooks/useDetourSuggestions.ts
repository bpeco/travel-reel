import { useMemo } from 'react';
import { ItineraryDay, TripPlace } from '../types/api.types';
import { haversineDistance } from '../utils/routing';

export interface DetourSuggestion {
  place: TripPlace;
  detourKm: number;
  insertAfterStopIndex: number;
  bestDayId?: string;
  bestDayNumber?: number;
  insertAfterStopName: string;
  insertBeforeStopName?: string;
}

const MAX_DETOUR_KM = 1.0;
const MAX_SUGGESTIONS = 5;

/**
 * Computes which trip places are "on the way" (low detour cost) between
 * consecutive itinerary stops. Returns up to 5 suggestions sorted by
 * ascending detour distance.
 */
export function useDetourSuggestions(
  days: ItineraryDay[],
  tripPlaces: TripPlace[]
): DetourSuggestion[] {
  return useMemo(() => {
    if (!days || days.length === 0 || !tripPlaces || tripPlaces.length === 0) {
      return [];
    }

    // Collect all stop location IDs to exclude places already in itinerary
    const stopLocationIds = new Set<string>();
    for (const day of days) {
      for (const stop of day.stops) {
        stopLocationIds.add(stop.location.id);
      }
    }

    const candidates = tripPlaces.filter((p) => !stopLocationIds.has(p.locationId));
    if (candidates.length === 0) return [];

    const suggestions: DetourSuggestion[] = [];

    for (const place of candidates) {
      let bestDetour = Infinity;
      let bestInsertAfter = 0;
      let bestDayId: string | undefined;
      let bestDayNumber: number | undefined;
      let bestAfterName = '';
      let bestBeforeName: string | undefined;

      for (const day of days) {
        const dayStops = day.stops;
        if (dayStops.length < 2) continue;

        for (let i = 0; i < dayStops.length - 1; i++) {
          const a = dayStops[i].location;
          const b = dayStops[i + 1].location;
          const pLoc = place.location;

          const detour =
            haversineDistance(a, pLoc) +
            haversineDistance(pLoc, b) -
            haversineDistance(a, b);

          if (detour < bestDetour) {
            bestDetour = detour;
            bestInsertAfter = dayStops[i].orderIndex;
            bestDayId = day.id;
            bestDayNumber = day.dayNumber;
            bestAfterName = dayStops[i].location.name;
            bestBeforeName = dayStops[i + 1].location.name;
          }
        }
      }

      if (bestDetour <= MAX_DETOUR_KM) {
        suggestions.push({
          place,
          detourKm: Math.round(bestDetour * 100) / 100,
          insertAfterStopIndex: bestInsertAfter,
          bestDayId,
          bestDayNumber,
          insertAfterStopName: bestAfterName,
          insertBeforeStopName: bestBeforeName,
        });
      }
    }

    suggestions.sort((a, b) => a.detourKm - b.detourKm);
    return suggestions.slice(0, MAX_SUGGESTIONS);
  }, [days, tripPlaces]);
}
