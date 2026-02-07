/**
 * Routing utilities for itinerary optimization.
 * Implements haversine distance, nearest-neighbor greedy algorithm,
 * and 2-opt improvement for uncrossing paths.
 */

export interface RoutableLocation {
  id: string;
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

/**
 * Calculate the great-circle distance between two points using the Haversine formula.
 * Returns distance in kilometers.
 */
export function haversineDistance(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Calculate the total route distance by summing consecutive haversine distances.
 */
export function totalDistance<T extends RoutableLocation>(route: T[]): number {
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    total += haversineDistance(route[i], route[i + 1]);
  }
  return total;
}

/**
 * Improve a route using 2-opt edge swaps.
 * Iteratively reverses segments to uncross paths until no improvement is found.
 */
function twoOpt<T extends RoutableLocation>(route: T[]): T[] {
  if (route.length < 4) return route;

  let improved = true;
  let best = [...route];

  while (improved) {
    improved = false;
    for (let i = 1; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const d1 =
          haversineDistance(best[i - 1], best[i]) +
          (j + 1 < best.length
            ? haversineDistance(best[j], best[j + 1])
            : 0);
        const d2 =
          haversineDistance(best[i - 1], best[j]) +
          (j + 1 < best.length
            ? haversineDistance(best[i], best[j + 1])
            : 0);

        if (d2 < d1) {
          const reversed = best.slice(i, j + 1).reverse();
          best = [...best.slice(0, i), ...reversed, ...best.slice(j + 1)];
          improved = true;
        }
      }
    }
  }

  return best;
}

/**
 * Find the optimal insertion index for a new location in an existing route.
 * Tests every position and picks the one that minimizes total distance increase.
 * Returns the 0-based index where the new location should be inserted.
 */
export function findOptimalInsertionIndex<T extends RoutableLocation>(
  route: T[],
  newLocation: { lat: number; lng: number }
): number {
  if (route.length === 0) return 0;
  if (route.length === 1) return 1;

  let bestIndex = route.length; // default: append at end
  let bestCost = Infinity;

  for (let i = 0; i <= route.length; i++) {
    let cost: number;

    if (i === 0) {
      // Insert at beginning: new distance to first, minus nothing removed
      cost = haversineDistance(newLocation, route[0]);
    } else if (i === route.length) {
      // Append at end: distance from last to new
      cost = haversineDistance(route[route.length - 1], newLocation);
    } else {
      // Insert between i-1 and i: remove edge (i-1,i), add edges (i-1,new) and (new,i)
      const removedEdge = haversineDistance(route[i - 1], route[i]);
      const newEdge1 = haversineDistance(route[i - 1], newLocation);
      const newEdge2 = haversineDistance(newLocation, route[i]);
      cost = newEdge1 + newEdge2 - removedEdge;
    }

    if (cost < bestCost) {
      bestCost = cost;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/**
 * Optimize route order using nearest-neighbor greedy algorithm
 * followed by 2-opt improvement to uncross paths.
 * Starts from the first location and always visits the closest unvisited next,
 * then iteratively swaps edges to reduce total distance.
 * Returns locations in optimized order.
 */
export function optimizeRoute<T extends RoutableLocation>(locations: T[]): T[] {
  if (locations.length <= 1) return [...locations];

  const result: T[] = [locations[0]];
  const remaining = new Set<number>(
    locations.map((_, i) => i).filter((i) => i !== 0)
  );

  while (remaining.size > 0) {
    const current = result[result.length - 1];
    let nearestIdx = -1;
    let minDist = Infinity;

    for (const idx of remaining) {
      const dist = haversineDistance(current, locations[idx]);
      if (dist < minDist) {
        minDist = dist;
        nearestIdx = idx;
      }
    }

    result.push(locations[nearestIdx]);
    remaining.delete(nearestIdx);
  }

  return twoOpt(result);
}
