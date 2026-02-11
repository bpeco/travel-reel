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
 * Optimize route order using nearest-neighbor greedy algorithm
 * followed by 2-opt improvement to uncross paths.
 * Starts from the location at startIndex (or first location if not specified)
 * and always visits the closest unvisited next,
 * then iteratively swaps edges to reduce total distance.
 * Returns locations in optimized order.
 *
 * @param locations - Array of routable locations
 * @param startIndex - Optional index of the starting location (defaults to 0)
 */
export function optimizeRoute<T extends RoutableLocation>(
  locations: T[],
  startIndex?: number
): T[] {
  if (locations.length <= 1) return [...locations];

  const startIdx = startIndex ?? 0;
  if (startIdx < 0 || startIdx >= locations.length) {
    throw new Error(`startIndex ${startIdx} is out of bounds for array of length ${locations.length}`);
  }

  const result: T[] = [locations[startIdx]];
  const remaining = new Set<number>(
    locations.map((_, i) => i).filter((i) => i !== startIdx)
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
