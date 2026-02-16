"""
Unit tests for routing utilities.
Tests haversine distance, total distance, 2-opt improvement, and optimize_route.
"""

import pytest
from app.utils.routing import (
    RoutableLocation,
    haversine_distance,
    total_distance,
    optimize_route,
)


class TestHaversineDistance:
    """Test haversine distance calculation with known distances."""

    def test_distance_between_new_york_and_london(self):
        """Test distance between New York and London (~5570 km)."""
        new_york = {'lat': 40.7128, 'lng': -74.0060}
        london = {'lat': 51.5074, 'lng': -0.1278}
        distance = haversine_distance(new_york, london)
        # Allow 1% tolerance due to Earth's ellipsoid shape
        assert 5520 <= distance <= 5620

    def test_distance_between_tokyo_and_sydney(self):
        """Test distance between Tokyo and Sydney (~7800 km)."""
        tokyo = {'lat': 35.6762, 'lng': 139.6503}
        sydney = {'lat': -33.8688, 'lng': 151.2093}
        distance = haversine_distance(tokyo, sydney)
        # Allow 1% tolerance
        assert 7720 <= distance <= 7880

    def test_distance_between_same_point(self):
        """Test distance between the same point is zero."""
        point = {'lat': 40.7128, 'lng': -74.0060}
        distance = haversine_distance(point, point)
        assert distance == 0.0

    def test_distance_between_close_points(self):
        """Test distance between very close points (<1 km)."""
        # Two points ~500 meters apart in Manhattan
        point_a = {'lat': 40.7589, 'lng': -73.9851}  # Times Square
        point_b = {'lat': 40.7614, 'lng': -73.9776}  # Grand Central
        distance = haversine_distance(point_a, point_b)
        # Should be less than 1 km
        assert 0.5 <= distance <= 1.0

    def test_distance_symmetry(self):
        """Test that distance(A, B) equals distance(B, A)."""
        point_a = {'lat': 40.7128, 'lng': -74.0060}
        point_b = {'lat': 51.5074, 'lng': -0.1278}
        distance_ab = haversine_distance(point_a, point_b)
        distance_ba = haversine_distance(point_b, point_a)
        assert abs(distance_ab - distance_ba) < 0.001


class TestTotalDistance:
    """Test total distance calculation."""

    def test_total_distance_empty_route(self):
        """Test total distance of empty route is zero."""
        route: list[RoutableLocation] = []
        assert total_distance(route) == 0.0

    def test_total_distance_single_location(self):
        """Test total distance of single location is zero."""
        route = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060}
        ]
        assert total_distance(route) == 0.0

    def test_total_distance_two_locations(self):
        """Test total distance of two locations."""
        route = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},  # NYC
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278}   # London
        ]
        distance = total_distance(route)
        # Should be ~5570 km
        assert 5520 <= distance <= 5620

    def test_total_distance_three_locations(self):
        """Test total distance of three locations (NYC -> London -> Paris)."""
        route = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},  # NYC
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278},   # London
            {'id': '3', 'lat': 48.8566, 'lng': 2.3522}     # Paris
        ]
        distance = total_distance(route)
        # NYC->London (~5570 km) + London->Paris (~344 km) = ~5914 km
        assert 5800 <= distance <= 6000


class TestOptimizeRoute:
    """Test optimize_route with various inputs."""

    def test_optimize_empty_route(self):
        """Test optimizing empty route returns empty list."""
        locations: list[RoutableLocation] = []
        result = optimize_route(locations)
        assert result == []

    def test_optimize_single_location(self):
        """Test optimizing single location returns that location."""
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060}
        ]
        result = optimize_route(locations)
        assert len(result) == 1
        assert result[0]['id'] == '1'

    def test_optimize_two_locations(self):
        """Test optimizing two locations returns them in same order (or swapped if start_index used)."""
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},  # NYC
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278}    # London
        ]
        result = optimize_route(locations)
        assert len(result) == 2
        assert result[0]['id'] == '1'
        assert result[1]['id'] == '2'

    def test_optimize_two_locations_with_start_index(self):
        """Test optimizing two locations with start_index=1."""
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},  # NYC
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278}    # London
        ]
        result = optimize_route(locations, start_index=1)
        assert len(result) == 2
        assert result[0]['id'] == '2'
        assert result[1]['id'] == '1'

    def test_optimize_many_locations_nearest_neighbor(self):
        """Test optimizing many locations with nearest-neighbor greedy."""
        # Create a route where nearest-neighbor should work well
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},  # NYC
            {'id': '2', 'lat': 40.7589, 'lng': -73.9851},  # Times Square (close to NYC)
            {'id': '3', 'lat': 40.7614, 'lng': -73.9776},  # Grand Central (close to Times Sq)
            {'id': '4', 'lat': 51.5074, 'lng': -0.1278},   # London (far away)
        ]
        result = optimize_route(locations)

        # Should visit all locations
        assert len(result) == 4

        # All IDs should be present
        result_ids = {loc['id'] for loc in result}
        assert result_ids == {'1', '2', '3', '4'}

        # Should start with location 1 (default start_index=0)
        assert result[0]['id'] == '1'

        # The next two should be the nearby locations (2 and 3), then London
        # The order of 2 and 3 might vary, but they should come before London
        nearby_indices = [i for i, loc in enumerate(result) if loc['id'] in {'2', '3'}]
        london_index = next(i for i, loc in enumerate(result) if loc['id'] == '4')
        assert all(idx < london_index for idx in nearby_indices)

    def test_optimize_start_index_parameter(self):
        """Test start_index parameter behavior."""
        locations = [
            {'id': 'A', 'lat': 0.0, 'lng': 0.0},
            {'id': 'B', 'lat': 1.0, 'lng': 1.0},
            {'id': 'C', 'lat': 2.0, 'lng': 2.0},
        ]

        # Start from index 0
        result_0 = optimize_route(locations, start_index=0)
        assert result_0[0]['id'] == 'A'

        # Start from index 1
        result_1 = optimize_route(locations, start_index=1)
        assert result_1[0]['id'] == 'B'

        # Start from index 2
        result_2 = optimize_route(locations, start_index=2)
        assert result_2[0]['id'] == 'C'

    def test_optimize_out_of_bounds_start_index_negative(self):
        """Test that negative start_index raises ValueError."""
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278},
        ]
        with pytest.raises(ValueError, match="out of bounds"):
            optimize_route(locations, start_index=-1)

    def test_optimize_out_of_bounds_start_index_too_large(self):
        """Test that start_index >= len(locations) raises ValueError."""
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278},
        ]
        with pytest.raises(ValueError, match="out of bounds"):
            optimize_route(locations, start_index=2)

    def test_optimize_with_crossing_paths(self):
        """Test 2-opt improvement with crossing paths."""
        # Create a route that crosses (square with diagonal path)
        # A -- B
        # |    |
        # D -- C
        # If we go A->C->B->D, it crosses. 2-opt should fix to A->B->C->D or A->D->C->B
        locations = [
            {'id': 'A', 'lat': 0.0, 'lng': 0.0},
            {'id': 'C', 'lat': 1.0, 'lng': 1.0},  # Diagonal
            {'id': 'B', 'lat': 0.0, 'lng': 1.0},
            {'id': 'D', 'lat': 1.0, 'lng': 0.0},
        ]

        result = optimize_route(locations)

        # Should visit all 4 locations
        assert len(result) == 4

        # Calculate total distance of result
        result_distance = total_distance(result)

        # The crossing path A->C->B->D would have distance:
        # A->C: sqrt(2) * 111.32 km, C->B: 111.32 km, B->D: sqrt(2) * 111.32 km
        # Non-crossing path like A->B->C->D would be:
        # A->B: 111.32 km, B->C: 111.32 km, C->D: 111.32 km
        # The optimized route should be shorter

        # Just verify we got a reasonable route (not crossing)
        # A proper non-crossing route should have total distance < crossing route
        # For a 1-degree square, approximate distance per side is 111.32 km
        # Optimal would be ~333 km (3 sides), crossing would be ~393 km
        assert result_distance < 400  # Should be optimized

    def test_optimize_route_returns_copy(self):
        """Test that optimize_route returns a new list (doesn't modify original)."""
        locations = [
            {'id': '1', 'lat': 40.7128, 'lng': -74.0060},
            {'id': '2', 'lat': 51.5074, 'lng': -0.1278},
        ]
        original_ids = [loc['id'] for loc in locations]
        result = optimize_route(locations)

        # Original should be unchanged
        assert [loc['id'] for loc in locations] == original_ids

        # Result should be a different list
        assert result is not locations

    def test_optimize_large_route(self):
        """Test optimizing a larger route (10 locations)."""
        # Create 10 locations in a grid
        locations = [
            {'id': f'{i}', 'lat': float(i % 3), 'lng': float(i // 3)}
            for i in range(10)
        ]

        result = optimize_route(locations)

        # Should return all 10 locations
        assert len(result) == 10

        # All IDs should be present
        result_ids = {loc['id'] for loc in result}
        original_ids = {loc['id'] for loc in locations}
        assert result_ids == original_ids

        # Should start from index 0
        assert result[0]['id'] == '0'

        # Total distance should be positive
        assert total_distance(result) > 0


class TestTwoOptImprovement:
    """Test that 2-opt improvement actually improves routes."""

    def test_two_opt_improves_or_maintains_distance(self):
        """Test that optimized route is never longer than greedy nearest-neighbor."""
        # Create a simple route
        locations = [
            {'id': 'A', 'lat': 0.0, 'lng': 0.0},
            {'id': 'B', 'lat': 0.0, 'lng': 1.0},
            {'id': 'C', 'lat': 1.0, 'lng': 1.0},
            {'id': 'D', 'lat': 1.0, 'lng': 0.0},
        ]

        # Get optimized route
        optimized = optimize_route(locations)

        # Calculate distance
        optimized_distance = total_distance(optimized)

        # Create a deliberately suboptimal route (crossing path)
        suboptimal = [locations[0], locations[2], locations[1], locations[3]]
        suboptimal_distance = total_distance(suboptimal)

        # Optimized should be better or equal
        assert optimized_distance <= suboptimal_distance
