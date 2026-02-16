"""
Routing utilities for itinerary optimization.
Implements haversine distance, nearest-neighbor greedy algorithm,
and 2-opt improvement for uncrossing paths.

This is a faithful port of backend/src/utils/routing.ts
"""

import math
from typing import TypedDict


class RoutableLocation(TypedDict):
    """Location with coordinates for routing."""
    id: str
    lat: float
    lng: float


EARTH_RADIUS_KM = 6371


def haversine_distance(
    a: dict[str, float],
    b: dict[str, float]
) -> float:
    """
    Calculate the great-circle distance between two points using the Haversine formula.
    Returns distance in kilometers.

    Args:
        a: Dictionary with 'lat' and 'lng' keys
        b: Dictionary with 'lat' and 'lng' keys

    Returns:
        Distance in kilometers
    """
    def to_rad(deg: float) -> float:
        return (deg * math.pi) / 180

    d_lat = to_rad(b['lat'] - a['lat'])
    d_lng = to_rad(b['lng'] - a['lng'])

    sin_d_lat = math.sin(d_lat / 2)
    sin_d_lng = math.sin(d_lng / 2)

    h = (sin_d_lat * sin_d_lat +
         math.cos(to_rad(a['lat'])) * math.cos(to_rad(b['lat'])) * sin_d_lng * sin_d_lng)

    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(h))


def total_distance(route: list[RoutableLocation]) -> float:
    """
    Calculate the total route distance by summing consecutive haversine distances.

    Args:
        route: List of locations in order

    Returns:
        Total distance in kilometers
    """
    total = 0.0
    for i in range(len(route) - 1):
        total += haversine_distance(route[i], route[i + 1])
    return total


def _two_opt(route: list[RoutableLocation]) -> list[RoutableLocation]:
    """
    Improve a route using 2-opt edge swaps.
    Iteratively reverses segments to uncross paths until no improvement is found.

    Args:
        route: List of locations to optimize

    Returns:
        Optimized route
    """
    if len(route) < 4:
        return route

    improved = True
    best = route.copy()

    while improved:
        improved = False
        for i in range(1, len(best) - 1):
            for j in range(i + 1, len(best)):
                # Calculate distance of current edges
                d1 = haversine_distance(best[i - 1], best[i])
                if j + 1 < len(best):
                    d1 += haversine_distance(best[j], best[j + 1])

                # Calculate distance of swapped edges
                d2 = haversine_distance(best[i - 1], best[j])
                if j + 1 < len(best):
                    d2 += haversine_distance(best[i], best[j + 1])

                # If swapping improves the route, do it
                if d2 < d1:
                    reversed_segment = best[i:j + 1]
                    reversed_segment.reverse()
                    best = best[:i] + reversed_segment + best[j + 1:]
                    improved = True

    return best


def optimize_route(
    locations: list[RoutableLocation],
    start_index: int | None = None
) -> list[RoutableLocation]:
    """
    Optimize route order using nearest-neighbor greedy algorithm
    followed by 2-opt improvement to uncross paths.
    Starts from the location at start_index (or first location if not specified)
    and always visits the closest unvisited next,
    then iteratively swaps edges to reduce total distance.
    Returns locations in optimized order.

    Args:
        locations: List of routable locations
        start_index: Optional index of the starting location (defaults to 0)

    Returns:
        Locations in optimized order

    Raises:
        ValueError: If start_index is out of bounds
    """
    if len(locations) <= 1:
        return locations.copy()

    start_idx = start_index if start_index is not None else 0
    if start_idx < 0 or start_idx >= len(locations):
        raise ValueError(
            f"startIndex {start_idx} is out of bounds for array of length {len(locations)}"
        )

    result: list[RoutableLocation] = [locations[start_idx]]
    remaining = set(i for i in range(len(locations)) if i != start_idx)

    while len(remaining) > 0:
        current = result[-1]
        nearest_idx = -1
        min_dist = float('inf')

        for idx in remaining:
            dist = haversine_distance(current, locations[idx])
            if dist < min_dist:
                min_dist = dist
                nearest_idx = idx

        result.append(locations[nearest_idx])
        remaining.remove(nearest_idx)

    return _two_opt(result)
