import '../setup';
import { haversineDistance, optimizeRoute, totalDistance, RoutableLocation } from '../../src/utils/routing';

describe('haversineDistance', () => {
  it('should return 0 for same point', () => {
    const point = { lat: 48.8584, lng: 2.2945 };
    expect(haversineDistance(point, point)).toBeCloseTo(0, 5);
  });

  it('should calculate distance between Paris and London (~343 km)', () => {
    const paris = { lat: 48.8566, lng: 2.3522 };
    const london = { lat: 51.5074, lng: -0.1278 };
    const distance = haversineDistance(paris, london);
    expect(distance).toBeGreaterThan(330);
    expect(distance).toBeLessThan(360);
  });

  it('should calculate distance between NYC and LA (~3940 km)', () => {
    const nyc = { lat: 40.7128, lng: -74.006 };
    const la = { lat: 34.0522, lng: -118.2437 };
    const distance = haversineDistance(nyc, la);
    expect(distance).toBeGreaterThan(3900);
    expect(distance).toBeLessThan(4000);
  });

  it('should calculate distance between Tokyo and Sydney (~7823 km)', () => {
    const tokyo = { lat: 35.6762, lng: 139.6503 };
    const sydney = { lat: -33.8688, lng: 151.2093 };
    const distance = haversineDistance(tokyo, sydney);
    expect(distance).toBeGreaterThan(7700);
    expect(distance).toBeLessThan(7900);
  });

  it('should be symmetric (distance A→B == B→A)', () => {
    const a = { lat: 48.8566, lng: 2.3522 };
    const b = { lat: 41.9028, lng: 12.4964 };
    expect(haversineDistance(a, b)).toBeCloseTo(haversineDistance(b, a), 10);
  });
});

describe('optimizeRoute', () => {
  it('should return empty array for empty input', () => {
    expect(optimizeRoute([])).toEqual([]);
  });

  it('should return single location unchanged', () => {
    const locations: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
    ];
    const result = optimizeRoute(locations);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });

  it('should return two locations unchanged (already optimal)', () => {
    const locations: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
      { id: '2', lat: 1, lng: 1 },
    ];
    const result = optimizeRoute(locations);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('1');
    expect(result[1].id).toBe('2');
  });

  it('should optimize a triangle route (nearest-neighbor from first)', () => {
    // Three cities roughly forming a triangle:
    // Start at Paris, closest is Brussels (~264km), then Amsterdam (~172km from Brussels)
    const paris: RoutableLocation = { id: 'paris', lat: 48.8566, lng: 2.3522 };
    const amsterdam: RoutableLocation = { id: 'amsterdam', lat: 52.3676, lng: 4.9041 };
    const brussels: RoutableLocation = { id: 'brussels', lat: 50.8503, lng: 4.3517 };

    const result = optimizeRoute([paris, amsterdam, brussels]);
    expect(result).toHaveLength(3);
    expect(result[0].id).toBe('paris');
    // Brussels is closer to Paris than Amsterdam
    expect(result[1].id).toBe('brussels');
    expect(result[2].id).toBe('amsterdam');
  });

  it('should not mutate the original array', () => {
    const locations: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
      { id: '2', lat: 10, lng: 10 },
      { id: '3', lat: 5, lng: 5 },
    ];
    const original = [...locations];
    optimizeRoute(locations);
    expect(locations).toEqual(original);
  });

  it('should include all locations exactly once', () => {
    const locations: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
      { id: '2', lat: 10, lng: 10 },
      { id: '3', lat: 20, lng: 20 },
      { id: '4', lat: 5, lng: 5 },
    ];
    const result = optimizeRoute(locations);
    const ids = result.map((l) => l.id).sort();
    expect(ids).toEqual(['1', '2', '3', '4']);
  });

  it('should always start with the first location', () => {
    const locations: RoutableLocation[] = [
      { id: 'start', lat: -33.8688, lng: 151.2093 },
      { id: 'far', lat: 35.6762, lng: 139.6503 },
      { id: 'near', lat: -33.0, lng: 151.0 },
    ];
    const result = optimizeRoute(locations);
    expect(result[0].id).toBe('start');
  });
});

describe('totalDistance', () => {
  it('should return 0 for empty route', () => {
    expect(totalDistance([])).toBe(0);
  });

  it('should return 0 for single location', () => {
    expect(totalDistance([{ id: '1', lat: 0, lng: 0 }])).toBe(0);
  });

  it('should sum consecutive distances', () => {
    const a = { id: 'a', lat: 0, lng: 0 };
    const b = { id: 'b', lat: 1, lng: 0 };
    const c = { id: 'c', lat: 2, lng: 0 };
    const total = totalDistance([a, b, c]);
    const ab = haversineDistance(a, b);
    const bc = haversineDistance(b, c);
    expect(total).toBeCloseTo(ab + bc, 5);
  });
});

describe('2-opt improvement', () => {
  it('should uncross a zigzag path across a square', () => {
    // Four points forming a square, given in zigzag order that crosses:
    // SW -> NE -> NW -> SE (crossing diagonals)
    // Optimal: SW -> NW -> NE -> SE (perimeter walk)
    const sw: RoutableLocation = { id: 'sw', lat: 0, lng: 0 };
    const ne: RoutableLocation = { id: 'ne', lat: 1, lng: 1 };
    const nw: RoutableLocation = { id: 'nw', lat: 1, lng: 0 };
    const se: RoutableLocation = { id: 'se', lat: 0, lng: 1 };

    const crossed = [sw, ne, nw, se];
    const crossedDist = totalDistance(crossed);

    const optimized = optimizeRoute(crossed);
    const optimizedDist = totalDistance(optimized);

    expect(optimizedDist).toBeLessThan(crossedDist);
  });

  it('should preserve all locations after optimization', () => {
    const locations: RoutableLocation[] = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'b', lat: 2, lng: 2 },
      { id: 'c', lat: 1, lng: 0 },
      { id: 'd', lat: 0, lng: 2 },
      { id: 'e', lat: 2, lng: 0 },
    ];
    const result = optimizeRoute(locations);
    const ids = result.map((l) => l.id).sort();
    expect(ids).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('should handle 3 or fewer locations without error', () => {
    const three: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
      { id: '2', lat: 1, lng: 1 },
      { id: '3', lat: 2, lng: 0 },
    ];
    expect(() => optimizeRoute(three)).not.toThrow();
    expect(optimizeRoute(three)).toHaveLength(3);

    const two: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
      { id: '2', lat: 1, lng: 1 },
    ];
    expect(() => optimizeRoute(two)).not.toThrow();
    expect(optimizeRoute(two)).toHaveLength(2);
  });

  it('should still start with the first location after 2-opt', () => {
    const locations: RoutableLocation[] = [
      { id: 'start', lat: 0, lng: 0 },
      { id: 'b', lat: 2, lng: 2 },
      { id: 'c', lat: 1, lng: 0 },
      { id: 'd', lat: 0, lng: 2 },
    ];
    const result = optimizeRoute(locations);
    expect(result[0].id).toBe('start');
  });
});

describe('optimizeRoute with startIndex', () => {
  it('should start from the specified index', () => {
    const locations: RoutableLocation[] = [
      { id: 'first', lat: 0, lng: 0 },
      { id: 'second', lat: 1, lng: 1 },
      { id: 'third', lat: 2, lng: 2 },
    ];
    const result = optimizeRoute(locations, 1);
    expect(result[0].id).toBe('second');
  });

  it('should include all locations when starting from non-zero index', () => {
    const locations: RoutableLocation[] = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'b', lat: 10, lng: 10 },
      { id: 'c', lat: 5, lng: 5 },
      { id: 'd', lat: 15, lng: 15 },
    ];
    const result = optimizeRoute(locations, 2);
    expect(result).toHaveLength(4);
    expect(result[0].id).toBe('c');
    const ids = result.map((l) => l.id).sort();
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });

  it('should throw error for out-of-bounds startIndex', () => {
    const locations: RoutableLocation[] = [
      { id: '1', lat: 0, lng: 0 },
      { id: '2', lat: 1, lng: 1 },
    ];
    expect(() => optimizeRoute(locations, 5)).toThrow('out of bounds');
    expect(() => optimizeRoute(locations, -1)).toThrow('out of bounds');
  });

  it('should work with startIndex 0 (same as default)', () => {
    const locations: RoutableLocation[] = [
      { id: 'start', lat: 0, lng: 0 },
      { id: 'middle', lat: 5, lng: 5 },
      { id: 'end', lat: 10, lng: 10 },
    ];
    const withoutIndex = optimizeRoute(locations);
    const withZeroIndex = optimizeRoute(locations, 0);
    expect(withZeroIndex).toEqual(withoutIndex);
  });

  it('should apply 2-opt after starting from specified index', () => {
    // Create a scenario where starting from a different point still benefits from 2-opt
    const locations: RoutableLocation[] = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'b', lat: 2, lng: 2 },
      { id: 'c', lat: 1, lng: 0 },
      { id: 'd', lat: 0, lng: 2 },
    ];
    const result = optimizeRoute(locations, 1);
    expect(result[0].id).toBe('b');
    expect(result).toHaveLength(4);
    // 2-opt should still optimize the route
    const distance = totalDistance(result);
    expect(distance).toBeGreaterThan(0);
  });
});
