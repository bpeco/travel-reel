import { renderHook, act, waitFor } from '@testing-library/react-native';
import * as apiModule from '../services/api';

// Mock the useAuth hook with a default implementation
const mockUseAuth = jest.fn();
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

// Mock the api service
jest.mock('../services/api', () => ({
  api: {
    getItinerary: jest.fn(),
    addStop: jest.fn(),
    removeStop: jest.fn(),
    reorderStops: jest.fn(),
  },
}));

// Mock supabase (needed by some transitive imports and confirmItinerary)
jest.mock('../services/supabase', () => ({
  supabase: {
    from: jest.fn(),
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
    },
  },
}));

// Import after mocks are set up
import { useItinerary } from '../hooks/useItinerary';
import { supabase } from '../services/supabase';

const mockItinerary = {
  id: 'itin-1',
  name: 'Tokyo Itinerary',
  status: 'draft',
  reelId: 'reel-1',
  tripId: 'trip-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  stops: [
    {
      id: 'stop-1',
      orderIndex: 0,
      distanceToNextKm: 3.5,
      location: {
        id: 'loc-1',
        name: 'Senso-ji Temple',
        lat: 35.7148,
        lng: 139.7967,
        placeId: 'ChIJ1',
        category: 'cultura',
        city: 'Tokyo',
        country: 'Japan',
      },
    },
    {
      id: 'stop-2',
      orderIndex: 1,
      distanceToNextKm: null,
      location: {
        id: 'loc-2',
        name: 'Ichiran Ramen',
        lat: 35.6595,
        lng: 139.7006,
        placeId: 'ChIJ2',
        category: 'gastronomia',
        city: 'Tokyo',
        country: 'Japan',
      },
    },
  ],
};

describe('useItinerary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset useAuth to default authenticated user
    mockUseAuth.mockReturnValue({ user: { id: 'test-user-id' } });
  });

  describe('fetchItinerary', () => {
    it('should fetch itinerary successfully', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useItinerary());

      expect(result.current.loading).toBe(false);
      expect(result.current.itinerary).toBeNull();

      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.itinerary).toEqual(mockItinerary);
      expect(result.current.error).toBeNull();
      expect(apiModule.api.getItinerary).toHaveBeenCalledWith('itin-1', 'test-user-id');
    });

    it('should handle fetch errors', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: null,
        error: 'Not found',
        status: 404,
      });

      const { result } = renderHook(() => useItinerary());

      await act(async () => {
        await result.current.fetchItinerary('itin-bad');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Not found');
      expect(result.current.itinerary).toBeNull();
    });

    it('should set loading state during fetch', async () => {
      let resolvePromise: (value: any) => void;
      const fetchPromise = new Promise((resolve) => {
        resolvePromise = resolve;
      });

      (apiModule.api.getItinerary as jest.Mock).mockReturnValue(fetchPromise);

      const { result } = renderHook(() => useItinerary());

      expect(result.current.loading).toBe(false);

      act(() => {
        result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(true);
      });

      await act(async () => {
        resolvePromise!({
          data: { itinerary: mockItinerary },
          error: null,
          status: 200,
        });
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });
    });

    it('should handle network errors', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockRejectedValue(
        new Error('Network error')
      );

      const { result } = renderHook(() => useItinerary());

      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Network error');
    });
  });

  describe('addStop', () => {
    it('should return error when user is not authenticated', async () => {
      // Override the mock for this test only
      mockUseAuth.mockReturnValue({ user: null });

      const { result } = renderHook(() => useItinerary());

      let addResult;
      await act(async () => {
        addResult = await result.current.addStop('itin-1', {
          placeId: 'p3',
          name: 'Tokyo Skytree',
          lat: 35.7101,
          lng: 139.8107,
          category: 'iconico',
          city: 'Tokyo',
          country: 'Japan',
        });
      });

      expect(addResult).toEqual({
        stop: null,
        error: 'User not authenticated',
      });
      expect(apiModule.api.addStop).not.toHaveBeenCalled();
    });

    it('should add a stop and update local state', async () => {
      const mockNewStop = {
        id: 'stop-3',
        orderIndex: 2,
        distanceToNextKm: null,
        location: {
          id: 'loc-3',
          name: 'Tokyo Skytree',
          lat: 35.7101,
          lng: 139.8107,
          placeId: 'p3',
          category: 'iconico',
          city: 'Tokyo',
          country: 'Japan',
        },
      };

      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.addStop as jest.Mock).mockResolvedValue({
        data: { stop: mockNewStop },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(2);
      });

      let addResult;
      await act(async () => {
        addResult = await result.current.addStop('itin-1', {
          placeId: 'p3',
          name: 'Tokyo Skytree',
          lat: 35.7101,
          lng: 139.8107,
          category: 'iconico',
          city: 'Tokyo',
          country: 'Japan',
        });
      });

      expect(addResult).toEqual({
        stop: mockNewStop,
        error: null,
      });

      expect(apiModule.api.addStop).toHaveBeenCalledWith('itin-1', {
        userId: 'test-user-id',
        placeId: 'p3',
        name: 'Tokyo Skytree',
        lat: 35.7101,
        lng: 139.8107,
        category: 'iconico',
        city: 'Tokyo',
        country: 'Japan',
      });

      // Check that local state was updated
      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(3);
      });

      expect(result.current.itinerary?.stops[2]).toEqual(mockNewStop);
    });

    it('should return error when API call fails', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.addStop as jest.Mock).mockResolvedValue({
        data: null,
        error: 'Failed to add stop',
        status: 500,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      const originalStopsCount = result.current.itinerary?.stops.length;

      let addResult;
      await act(async () => {
        addResult = await result.current.addStop('itin-1', {
          placeId: 'p3',
          name: 'Tokyo Skytree',
          lat: 35.7101,
          lng: 139.8107,
          category: 'iconico',
        });
      });

      expect(addResult).toEqual({
        stop: null,
        error: 'Failed to add stop',
      });

      // Local state should not be updated
      expect(result.current.itinerary?.stops).toHaveLength(originalStopsCount!);
    });

    it('should handle API exception gracefully', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.addStop as jest.Mock).mockRejectedValue(new Error('Network error'));

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      let addResult;
      await act(async () => {
        addResult = await result.current.addStop('itin-1', {
          placeId: 'p3',
          name: 'Tokyo Skytree',
          lat: 35.7101,
          lng: 139.8107,
          category: 'iconico',
        });
      });

      expect(addResult).toEqual({
        stop: null,
        error: 'Network error',
      });
    });
  });

  describe('removeStop', () => {
    it('should return error when user is not authenticated', async () => {
      // Override the mock for this test only
      mockUseAuth.mockReturnValue({ user: null });

      const { result } = renderHook(() => useItinerary());

      let removeResult;
      await act(async () => {
        removeResult = await result.current.removeStop('itin-1', 'stop-1');
      });

      expect(removeResult).toEqual({
        error: 'User not authenticated',
      });
      expect(apiModule.api.removeStop).not.toHaveBeenCalled();
    });

    it('should remove stop and reindex local state', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.removeStop as jest.Mock).mockResolvedValue({
        data: {},
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(2);
      });

      let removeResult;
      await act(async () => {
        removeResult = await result.current.removeStop('itin-1', 'stop-1');
      });

      expect(removeResult).toEqual({
        error: null,
      });

      expect(apiModule.api.removeStop).toHaveBeenCalledWith('itin-1', 'stop-1', 'test-user-id');

      // Check that local state was updated and reindexed
      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(1);
      });

      expect(result.current.itinerary?.stops[0].id).toBe('stop-2');
      expect(result.current.itinerary?.stops[0].orderIndex).toBe(0); // Reindexed from 1 to 0
    });

    it('should return error when API call fails', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.removeStop as jest.Mock).mockResolvedValue({
        data: null,
        error: 'Failed to remove stop',
        status: 500,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      const originalStopsCount = result.current.itinerary?.stops.length;

      let removeResult;
      await act(async () => {
        removeResult = await result.current.removeStop('itin-1', 'stop-1');
      });

      expect(removeResult).toEqual({
        error: 'Failed to remove stop',
      });

      // Local state should not be updated
      expect(result.current.itinerary?.stops).toHaveLength(originalStopsCount!);
    });

    it('should handle API exception gracefully', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.removeStop as jest.Mock).mockRejectedValue(new Error('Network error'));

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      let removeResult;
      await act(async () => {
        removeResult = await result.current.removeStop('itin-1', 'stop-1');
      });

      expect(removeResult).toEqual({
        error: 'Network error',
      });
    });

    it('should handle removing middle stop and reindex correctly', async () => {
      const mockNewStop = {
        id: 'stop-3',
        orderIndex: 2,
        distanceToNextKm: null,
        location: {
          id: 'loc-3',
          name: 'Tokyo Skytree',
          lat: 35.7101,
          lng: 139.8107,
          placeId: 'p3',
          category: 'iconico',
          city: 'Tokyo',
          country: 'Japan',
        },
      };

      const threeStopItinerary = {
        ...mockItinerary,
        stops: [...mockItinerary.stops, mockNewStop],
      };

      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: threeStopItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.removeStop as jest.Mock).mockResolvedValue({
        data: {},
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary with 3 stops
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(3);
      });

      // Remove middle stop
      await act(async () => {
        await result.current.removeStop('itin-1', 'stop-2');
      });

      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(2);
      });

      // Check that remaining stops are correctly reindexed
      expect(result.current.itinerary?.stops[0].id).toBe('stop-1');
      expect(result.current.itinerary?.stops[0].orderIndex).toBe(0);
      expect(result.current.itinerary?.stops[1].id).toBe('stop-3');
      expect(result.current.itinerary?.stops[1].orderIndex).toBe(1);
    });
  });

  describe('reorderStops', () => {
    it('should return error when user is not authenticated', async () => {
      // Override the mock for this test only
      mockUseAuth.mockReturnValue({ user: null });

      const { result } = renderHook(() => useItinerary());

      let reorderResult;
      await act(async () => {
        reorderResult = await result.current.reorderStops('itin-1', ['stop-2', 'stop-1']);
      });

      expect(reorderResult).toEqual({
        error: 'User not authenticated',
      });
      expect(apiModule.api.reorderStops).not.toHaveBeenCalled();
    });

    it('should optimistically reorder stops', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.reorderStops as jest.Mock).mockResolvedValue({
        data: {},
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary?.stops[0].id).toBe('stop-1');
      });

      // Initial order: stop-1 (index 0), stop-2 (index 1)
      expect(result.current.itinerary?.stops[0].id).toBe('stop-1');
      expect(result.current.itinerary?.stops[1].id).toBe('stop-2');

      let reorderResult;
      await act(async () => {
        reorderResult = await result.current.reorderStops('itin-1', ['stop-2', 'stop-1']);
      });

      expect(reorderResult).toEqual({
        error: null,
      });

      expect(apiModule.api.reorderStops).toHaveBeenCalledWith('itin-1', {
        userId: 'test-user-id',
        stopIds: ['stop-2', 'stop-1'],
      });

      // Check that local state was optimistically updated
      await waitFor(() => {
        expect(result.current.itinerary?.stops[0].id).toBe('stop-2');
      });

      expect(result.current.itinerary?.stops[0].orderIndex).toBe(0);
      expect(result.current.itinerary?.stops[1].id).toBe('stop-1');
      expect(result.current.itinerary?.stops[1].orderIndex).toBe(1);
    });

    it('should revert on API failure by calling fetchItinerary', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.reorderStops as jest.Mock).mockResolvedValue({
        data: null,
        error: 'Failed to reorder stops',
        status: 500,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary).not.toBeNull();
      });

      const originalOrder = result.current.itinerary?.stops.map((s) => s.id);

      let reorderResult;
      await act(async () => {
        reorderResult = await result.current.reorderStops('itin-1', ['stop-2', 'stop-1']);
      });

      expect(reorderResult).toEqual({
        error: 'Failed to reorder stops',
      });

      // fetchItinerary should have been called to revert
      await waitFor(() => {
        expect(apiModule.api.getItinerary).toHaveBeenCalledTimes(2); // Initial fetch + revert fetch
      });

      // State should be reverted to original order
      expect(result.current.itinerary?.stops.map((s) => s.id)).toEqual(originalOrder);
    });

    it('should handle API exception gracefully', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.reorderStops as jest.Mock).mockRejectedValue(new Error('Network error'));

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary).not.toBeNull();
      });

      let reorderResult;
      await act(async () => {
        reorderResult = await result.current.reorderStops('itin-1', ['stop-2', 'stop-1']);
      });

      expect(reorderResult).toEqual({
        error: 'Network error',
      });
    });

    it('should handle reordering with missing stop IDs gracefully', async () => {
      (apiModule.api.getItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: mockItinerary },
        error: null,
        status: 200,
      });

      (apiModule.api.reorderStops as jest.Mock).mockResolvedValue({
        data: {},
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useItinerary());

      // Load initial itinerary
      await act(async () => {
        await result.current.fetchItinerary('itin-1');
      });

      await waitFor(() => {
        expect(result.current.itinerary).not.toBeNull();
      });

      // Try to reorder with invalid stop ID
      await act(async () => {
        await result.current.reorderStops('itin-1', ['stop-2', 'invalid-stop-id', 'stop-1']);
      });

      // Should only include valid stops in the reordered list
      await waitFor(() => {
        expect(result.current.itinerary?.stops).toHaveLength(2);
      });

      expect(result.current.itinerary?.stops[0].id).toBe('stop-2');
      expect(result.current.itinerary?.stops[1].id).toBe('stop-1');
    });
  });

  describe('confirmItinerary', () => {
    it('should delete unchecked stops and update status to confirmed', async () => {
      const mockDelete = jest.fn().mockReturnValue({
        in: jest.fn().mockResolvedValue({ error: null }),
      });

      const mockUpdate = jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      (supabase.from as jest.Mock).mockImplementation((table: string) => {
        if (table === 'stops') {
          return { delete: mockDelete };
        }
        if (table === 'itineraries') {
          return { update: mockUpdate };
        }
        return {};
      });

      const { result } = renderHook(() => useItinerary());

      let confirmResult;
      await act(async () => {
        confirmResult = await result.current.confirmItinerary('itin-1', ['stop-2']);
      });

      expect(confirmResult).toEqual({
        error: null,
      });

      expect(supabase.from).toHaveBeenCalledWith('stops');
      expect(mockDelete).toHaveBeenCalled();

      expect(supabase.from).toHaveBeenCalledWith('itineraries');
      expect(mockUpdate).toHaveBeenCalledWith({ status: 'confirmed' });
    });

    it('should handle delete error', async () => {
      const deleteError = new Error('Delete failed');
      const mockDelete = jest.fn().mockReturnValue({
        in: jest.fn().mockResolvedValue({ error: deleteError }),
      });

      (supabase.from as jest.Mock).mockImplementation((table: string) => {
        if (table === 'stops') {
          return { delete: mockDelete };
        }
        return {};
      });

      const { result } = renderHook(() => useItinerary());

      let confirmResult;
      await act(async () => {
        confirmResult = await result.current.confirmItinerary('itin-1', ['stop-2']);
      });

      expect(confirmResult).toEqual({
        error: 'Delete failed',
      });
    });

    it('should handle update error', async () => {
      const mockDelete = jest.fn().mockReturnValue({
        in: jest.fn().mockResolvedValue({ error: null }),
      });

      const updateError = new Error('Update failed');
      const mockUpdate = jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ error: updateError }),
      });

      (supabase.from as jest.Mock).mockImplementation((table: string) => {
        if (table === 'stops') {
          return { delete: mockDelete };
        }
        if (table === 'itineraries') {
          return { update: mockUpdate };
        }
        return {};
      });

      const { result } = renderHook(() => useItinerary());

      let confirmResult;
      await act(async () => {
        confirmResult = await result.current.confirmItinerary('itin-1', ['stop-2']);
      });

      expect(confirmResult).toEqual({
        error: 'Update failed',
      });
    });

    it('should skip delete when no unchecked stops', async () => {
      const mockDelete = jest.fn();
      const mockUpdate = jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      (supabase.from as jest.Mock).mockImplementation((table: string) => {
        if (table === 'stops') {
          return { delete: mockDelete };
        }
        if (table === 'itineraries') {
          return { update: mockUpdate };
        }
        return {};
      });

      const { result } = renderHook(() => useItinerary());

      let confirmResult;
      await act(async () => {
        confirmResult = await result.current.confirmItinerary('itin-1', []);
      });

      expect(confirmResult).toEqual({
        error: null,
      });

      // Delete should not be called
      expect(mockDelete).not.toHaveBeenCalled();

      // Update should still be called
      expect(mockUpdate).toHaveBeenCalledWith({ status: 'confirmed' });
    });
  });
});
