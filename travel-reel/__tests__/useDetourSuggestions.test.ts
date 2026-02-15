import './setup';
import { renderHook } from '@testing-library/react-native';
import { useDetourSuggestions } from '../hooks/useDetourSuggestions';
import { ItineraryDay, TripPlace } from '../types/api.types';

function makeStop(id: string, lat: number, lng: number, orderIndex: number, locationId?: string) {
  return {
    id,
    orderIndex,
    distanceToNextKm: null,
    userNotes: null,
    location: {
      id: locationId || `loc-${id}`,
      name: `Stop ${id}`,
      lat,
      lng,
      placeId: `place-${id}`,
      category: 'activities',
      city: 'Test City',
      country: 'Test Country',
    },
  };
}

function makePlace(id: string, lat: number, lng: number, locationId?: string): TripPlace {
  return {
    id,
    tripId: 'trip-1',
    locationId: locationId || `loc-place-${id}`,
    category: 'gastronomy',
    creatorTip: null,
    source: 'reel_extraction',
    reelId: null,
    createdAt: '2024-01-01',
    location: {
      name: `Place ${id}`,
      lat,
      lng,
      placeId: `gplace-${id}`,
      category: 'gastronomy',
      city: 'Test City',
      country: 'Test Country',
      photoUrl: null,
      rating: null,
      priceLevel: null,
    },
  };
}

// Paris coordinates: ~48.85, ~2.35
// 1km ≈ 0.009 degrees latitude at this latitude

describe('useDetourSuggestions', () => {
  it('returns empty array when no days', () => {
    const { result } = renderHook(() =>
      useDetourSuggestions([], [makePlace('p1', 48.855, 2.34)])
    );
    expect(result.current).toEqual([]);
  });

  it('returns empty array when no trip places', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [makeStop('s1', 48.85, 2.34, 0), makeStop('s2', 48.86, 2.35, 1)],
    }];
    const { result } = renderHook(() => useDetourSuggestions(days, []));
    expect(result.current).toEqual([]);
  });

  it('returns empty array when day has fewer than 2 stops', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [makeStop('s1', 48.85, 2.34, 0)],
    }];
    const { result } = renderHook(() =>
      useDetourSuggestions(days, [makePlace('p1', 48.855, 2.34)])
    );
    expect(result.current).toEqual([]);
  });

  it('filters out places already in stops (by locationId)', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.85, 2.34, 0, 'shared-loc'),
        makeStop('s2', 48.86, 2.35, 1),
      ],
    }];
    // Place has the same locationId as stop s1
    const places = [makePlace('p1', 48.855, 2.345, 'shared-loc')];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current).toEqual([]);
  });

  it('returns place that is on the direct path (near-zero detour)', () => {
    // Two stops along a line, place exactly in between
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.850, 2.340, 0),
        makeStop('s2', 48.860, 2.340, 1),
      ],
    }];
    // Place right in between (midpoint)
    const places = [makePlace('p1', 48.855, 2.340)];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current).toHaveLength(1);
    expect(result.current[0].place.id).toBe('p1');
    expect(result.current[0].detourKm).toBeLessThan(0.1); // essentially zero
    expect(result.current[0].insertAfterStopIndex).toBe(0);
  });

  it('excludes places with detour > 1km', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.850, 2.340, 0),
        makeStop('s2', 48.860, 2.340, 1),
      ],
    }];
    // Place far off to the side (about 5km east)
    const places = [makePlace('p1', 48.855, 2.420)];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current).toHaveLength(0);
  });

  it('returns max 5 suggestions', () => {
    // Create a long route with many close-by places
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.850, 2.340, 0),
        makeStop('s2', 48.860, 2.340, 1),
      ],
    }];
    // 7 places all on the direct path
    const places = Array.from({ length: 7 }, (_, i) =>
      makePlace(`p${i}`, 48.851 + i * 0.001, 2.340)
    );
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current.length).toBeLessThanOrEqual(5);
  });

  it('sorts suggestions by ascending detour', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.850, 2.340, 0),
        makeStop('s2', 48.860, 2.340, 1),
      ],
    }];
    // Two places: one closer to the path, one slightly off
    const places = [
      makePlace('p-far', 48.855, 2.347),  // slightly off-path
      makePlace('p-close', 48.855, 2.340), // on-path
    ];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current.length).toBeGreaterThanOrEqual(1);
    if (result.current.length >= 2) {
      expect(result.current[0].detourKm).toBeLessThanOrEqual(result.current[1].detourKm);
    }
  });

  it('returns correct insertAfterStopName and insertBeforeStopName', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.850, 2.340, 0),
        makeStop('s2', 48.860, 2.340, 1),
      ],
    }];
    // Place right in between
    const places = [makePlace('p1', 48.855, 2.340)];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current).toHaveLength(1);
    expect(result.current[0].insertAfterStopName).toBe('Stop s1');
    expect(result.current[0].insertBeforeStopName).toBe('Stop s2');
  });

  it('returns insertBeforeStopName as the next stop name', () => {
    const days: ItineraryDay[] = [{
      id: 'day-1',
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s1', 48.850, 2.340, 0),
        makeStop('s2', 48.855, 2.340, 1),
        makeStop('s3', 48.860, 2.340, 2),
      ],
    }];
    // Place between s2 and s3
    const places = [makePlace('p1', 48.8575, 2.340)];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current).toHaveLength(1);
    expect(result.current[0].insertAfterStopName).toBe('Stop s2');
    expect(result.current[0].insertBeforeStopName).toBe('Stop s3');
  });

  it('returns correct bestDayId and bestDayNumber for multi-day', () => {
    const days: ItineraryDay[] = [
      {
        id: 'day-1',
        dayNumber: 1,
        name: null,
        plannedDate: null,
        stops: [
          makeStop('s1', 48.850, 2.340, 0),
          makeStop('s2', 48.860, 2.340, 1),
        ],
      },
      {
        id: 'day-2',
        dayNumber: 2,
        name: null,
        plannedDate: null,
        stops: [
          makeStop('s3', 49.000, 2.500, 0),
          makeStop('s4', 49.010, 2.500, 1),
        ],
      },
    ];
    // Place on day 1 route
    const places = [makePlace('p1', 48.855, 2.340)];
    const { result } = renderHook(() => useDetourSuggestions(days, places));
    expect(result.current).toHaveLength(1);
    expect(result.current[0].bestDayId).toBe('day-1');
    expect(result.current[0].bestDayNumber).toBe(1);
  });
});
