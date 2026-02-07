import {
  haversineDistance,
  findOptimalInsertionIndex,
  optimizeRoute,
  totalDistance,
} from '../utils/routing';

describe('findOptimalInsertionIndex', () => {
  it('returns 0 for empty route', () => {
    const index = findOptimalInsertionIndex([], { lat: 40.0, lng: -3.0 });
    expect(index).toBe(0);
  });

  it('returns 1 for single-stop route', () => {
    const route = [{ id: 'a', lat: 40.0, lng: -3.0 }];
    const index = findOptimalInsertionIndex(route, { lat: 41.0, lng: -4.0 });
    expect(index).toBe(1);
  });

  it('inserts between two stops when optimal', () => {
    // Route: A (0,0) -> C (0,10)
    // New point: B (0,5) — should go between A and C
    const route = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'c', lat: 0, lng: 10 },
    ];
    const index = findOptimalInsertionIndex(route, { lat: 0, lng: 5 });
    expect(index).toBe(1);
  });

  it('appends at end when new point is far from middle', () => {
    // Route: A (0,0) -> B (0,1)
    // New point: C (0,10) — far east, best to append
    const route = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'b', lat: 0, lng: 1 },
    ];
    const index = findOptimalInsertionIndex(route, { lat: 0, lng: 10 });
    expect(index).toBe(2);
  });

  it('inserts at beginning when new point is closest to start', () => {
    // Route: B (0,5) -> C (0,10)
    // New point: A (0,0) — should go at beginning
    const route = [
      { id: 'b', lat: 0, lng: 5 },
      { id: 'c', lat: 0, lng: 10 },
    ];
    const index = findOptimalInsertionIndex(route, { lat: 0, lng: 0 });
    expect(index).toBe(0);
  });

  it('handles three-stop route correctly', () => {
    // Route: A (0,0) -> B (0,5) -> D (0,15)
    // New point: C (0,10) — should go between B and D
    const route = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'b', lat: 0, lng: 5 },
      { id: 'd', lat: 0, lng: 15 },
    ];
    const index = findOptimalInsertionIndex(route, { lat: 0, lng: 10 });
    expect(index).toBe(2);
  });
});

describe('haversineDistance', () => {
  it('returns 0 for same point', () => {
    const d = haversineDistance({ lat: 40.0, lng: -3.0 }, { lat: 40.0, lng: -3.0 });
    expect(d).toBeCloseTo(0);
  });

  it('returns approximately correct distance', () => {
    // New York to Los Angeles ≈ 3944 km
    const d = haversineDistance(
      { lat: 40.7128, lng: -74.006 },
      { lat: 34.0522, lng: -118.2437 }
    );
    expect(d).toBeGreaterThan(3900);
    expect(d).toBeLessThan(4000);
  });
});

describe('optimizeRoute', () => {
  it('returns empty array for empty input', () => {
    expect(optimizeRoute([])).toEqual([]);
  });

  it('returns same for single location', () => {
    const locs = [{ id: 'a', lat: 0, lng: 0 }];
    expect(optimizeRoute(locs)).toEqual(locs);
  });

  it('reorders to reduce total distance', () => {
    // A(0,0), C(0,10), B(0,5) — optimal order: A,B,C
    const locs = [
      { id: 'a', lat: 0, lng: 0 },
      { id: 'c', lat: 0, lng: 10 },
      { id: 'b', lat: 0, lng: 5 },
    ];
    const result = optimizeRoute(locs);
    const optimizedDistance = totalDistance(result);
    const originalDistance = totalDistance(locs);
    expect(optimizedDistance).toBeLessThanOrEqual(originalDistance);
  });
});
