import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useItinerary } from '../hooks/useItinerary';
import * as apiModule from '../services/api';

// Mock the useAuth hook
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'test-user-id' } }),
}));

// Mock the api service
jest.mock('../services/api', () => ({
  api: {
    getItinerary: jest.fn(),
  },
}));

// Mock supabase (needed by some transitive imports)
jest.mock('../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
    },
  },
}));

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
});
