import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useLocations } from '../hooks/useLocations';
import { mockSupabaseFrom } from './setup';
import * as apiModule from '../services/api';

// Mock the useAuth hook
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'test-user-id' } }),
}));

// Mock the api service
jest.mock('../services/api', () => ({
  api: {
    addLocation: jest.fn(),
    createItinerary: jest.fn(),
  },
}));

describe('useLocations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('fetchLocations', () => {
    it('should fetch locations and map data correctly', async () => {
      const mockData = [
        {
          id: 'extraction-1',
          raw_text: 'Eiffel Tower',
          user_confirmed: true,
          user_removed: false,
          locations: {
            name: 'Eiffel Tower',
            lat: 48.8584,
            lng: 2.2945,
            google_place_id: 'ChIJLU7jZClu5kcR4PcOOO6p3I0',
            category: 'iconico',
            city: 'Paris',
            country: 'France',
          },
        },
        {
          id: 'extraction-2',
          raw_text: 'Some restaurant',
          user_confirmed: false,
          user_removed: false,
          locations: null,
        },
      ];

      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: mockData, error: null }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        await result.current.fetchLocations('reel-123');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.locations).toHaveLength(2);
      expect(result.current.locations[0]).toEqual({
        id: 'extraction-1',
        rawText: 'Eiffel Tower',
        userConfirmed: true,
        userRemoved: false,
        resolvedLocation: {
          name: 'Eiffel Tower',
          lat: 48.8584,
          lng: 2.2945,
          placeId: 'ChIJLU7jZClu5kcR4PcOOO6p3I0',
          category: 'iconico',
          city: 'Paris',
          country: 'France',
        },
      });
      expect(result.current.locations[1]).toEqual({
        id: 'extraction-2',
        rawText: 'Some restaurant',
        userConfirmed: false,
        userRemoved: false,
        resolvedLocation: undefined,
      });
      expect(result.current.error).toBeNull();
    });

    it('should handle fetch errors', async () => {
      const fetchError = new Error('Fetch failed');
      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: null, error: fetchError }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        await result.current.fetchLocations('reel-123');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Fetch failed');
      expect(result.current.locations).toEqual([]);
    });
  });

  describe('confirmLocation', () => {
    it('should update location to confirmed', async () => {
      const mockData = [
        {
          id: 'extraction-1',
          raw_text: 'Eiffel Tower',
          user_confirmed: false,
          user_removed: false,
          locations: { name: 'Eiffel Tower', lat: 48.8584, lng: 2.2945, google_place_id: 'test', category: 'iconico' },
        },
      ];

      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: mockData, error: null }),
        update: jest.fn().mockReturnThis(),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        await result.current.fetchLocations('reel-123');
      });

      // Mock update call
      mockSupabaseFrom.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      await act(async () => {
        const { error } = await result.current.confirmLocation('extraction-1');
        expect(error).toBeNull();
      });

      expect(result.current.locations[0].userConfirmed).toBe(true);
    });

    it('should handle confirm errors', async () => {
      const updateError = new Error('Update failed');
      mockSupabaseFrom.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: updateError }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error } = await result.current.confirmLocation('extraction-1');
        expect(error).toBe('Update failed');
      });
    });
  });

  describe('removeLocation', () => {
    it('should update location to removed', async () => {
      const mockData = [
        {
          id: 'extraction-1',
          raw_text: 'Eiffel Tower',
          user_confirmed: false,
          user_removed: false,
          locations: { name: 'Eiffel Tower', lat: 48.8584, lng: 2.2945, google_place_id: 'test', category: 'iconico' },
        },
      ];

      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: mockData, error: null }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        await result.current.fetchLocations('reel-123');
      });

      mockSupabaseFrom.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      await act(async () => {
        const { error } = await result.current.removeLocation('extraction-1');
        expect(error).toBeNull();
      });

      expect(result.current.locations[0].userRemoved).toBe(true);
    });
  });

  describe('undoRemove', () => {
    it('should update location to not removed', async () => {
      const mockData = [
        {
          id: 'extraction-1',
          raw_text: 'Eiffel Tower',
          user_confirmed: false,
          user_removed: true,
          locations: { name: 'Eiffel Tower', lat: 48.8584, lng: 2.2945, google_place_id: 'test', category: 'iconico' },
        },
      ];

      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: mockData, error: null }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        await result.current.fetchLocations('reel-123');
      });

      mockSupabaseFrom.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ error: null }),
      });

      await act(async () => {
        const { error } = await result.current.undoRemove('extraction-1');
        expect(error).toBeNull();
      });

      expect(result.current.locations[0].userRemoved).toBe(false);
    });
  });

  describe('confirmAll', () => {
    it('should fetch extractions from DB, confirm them, and create itinerary', async () => {
      // confirmAll now fetches directly from DB instead of reading React state
      const dbExtractions = [
        { id: 'extraction-1', user_confirmed: false, user_removed: false },
        { id: 'extraction-2', user_confirmed: false, user_removed: false },
        { id: 'extraction-3', user_confirmed: false, user_removed: true },
      ];

      let callCount = 0;
      mockSupabaseFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // First call: select extractions from DB
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: dbExtractions, error: null }),
          };
        }
        // Second call: update confirmed
        return {
          update: jest.fn().mockReturnThis(),
          in: jest.fn().mockResolvedValue({ error: null }),
        };
      });

      // Mock the createItinerary API call
      (apiModule.api.createItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: { id: 'itin-123', name: 'Test', status: 'draft', stops: [] } },
        error: null,
        status: 201,
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error, itineraryId } = await result.current.confirmAll('reel-123', 'trip-123');
        expect(error).toBeNull();
        expect(itineraryId).toBe('itin-123');
      });

      expect(apiModule.api.createItinerary).toHaveBeenCalledWith({
        reelId: 'reel-123',
        tripId: 'trip-123',
        userId: 'test-user-id',
      });
    });

    it('should handle confirmAll with no locations to confirm but still create itinerary', async () => {
      const dbExtractions = [
        { id: 'extraction-1', user_confirmed: true, user_removed: false },
      ];

      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: dbExtractions, error: null }),
      });

      (apiModule.api.createItinerary as jest.Mock).mockResolvedValue({
        data: { itinerary: { id: 'itin-456', name: 'Test', status: 'draft', stops: [] } },
        error: null,
        status: 201,
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error, itineraryId } = await result.current.confirmAll('reel-123', 'trip-123');
        expect(error).toBeNull();
        expect(itineraryId).toBe('itin-456');
      });
    });

    it('should handle DB fetch errors in confirmAll', async () => {
      const fetchError = new Error('DB fetch failed');
      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: null, error: fetchError }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error } = await result.current.confirmAll('reel-123', 'trip-123');
        expect(error).toBe('DB fetch failed');
      });
    });

    it('should handle itinerary creation errors', async () => {
      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      (apiModule.api.createItinerary as jest.Mock).mockResolvedValue({
        data: null,
        error: 'No confirmed locations',
        status: 422,
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error } = await result.current.confirmAll('reel-123', 'trip-123');
        expect(error).toBe('No confirmed locations');
      });
    });
  });

  describe('addLocation', () => {
    it('should call API and refetch locations', async () => {
      const mockApiResponse = {
        data: { location: { rawText: 'New Location' } },
        error: null,
        status: 200,
      };

      (apiModule.api.addLocation as jest.Mock).mockResolvedValue(mockApiResponse);

      mockSupabaseFrom.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error } = await result.current.addLocation('New Location', 'reel-123');
        expect(error).toBeNull();
      });

      expect(apiModule.api.addLocation).toHaveBeenCalledWith('reel-123', {
        name: 'New Location',
        userId: 'test-user-id',
      });
    });

    it('should handle API errors', async () => {
      const mockApiResponse = {
        data: null,
        error: 'API error',
        status: 400,
      };

      (apiModule.api.addLocation as jest.Mock).mockResolvedValue(mockApiResponse);

      const { result } = renderHook(() => useLocations());

      await act(async () => {
        const { error } = await result.current.addLocation('New Location', 'reel-123');
        expect(error).toBe('API error');
      });
    });
  });
});
