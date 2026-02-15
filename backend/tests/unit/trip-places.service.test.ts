import {
  bulkSavePlaces,
  listTripPlaces,
  deleteTripPlace,
  resetTripPlacesClient,
} from '../../src/services/trip-places.service';

// Mock Supabase
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockIs = jest.fn();
const mockOrder = jest.fn();
const mockUpsert = jest.fn();
const mockUpdate = jest.fn();
const mockFrom = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom,
  })),
}));

jest.mock('../../src/config/env', () => ({
  getEnv: jest.fn(() => ({
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
    OPENAI_API_KEY: 'test-openai-key',
    GOOGLE_PLACES_API_KEY: 'test-places-key',
  })),
}));

describe('trip-places.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetTripPlacesClient();
  });

  describe('bulkSavePlaces', () => {
    it('should upsert places with reel source', async () => {
      const mockData = [
        {
          id: 'place-1',
          trip_id: 'trip-1',
          location_id: 'loc-1',
          category: 'gastronomy',
          creator_tip: 'Best pizza!',
          source: 'reel_extraction',
          reel_id: 'reel-1',
          created_at: '2023-01-01',
          deleted_at: null,
        },
      ];

      mockFrom.mockReturnValue({
        upsert: mockUpsert.mockReturnValue({
          select: mockSelect.mockResolvedValue({
            data: mockData,
            error: null,
          }),
        }),
      });

      const result = await bulkSavePlaces({
        tripId: 'trip-1',
        reelId: 'reel-1',
        places: [
          {
            locationId: 'loc-1',
            category: 'gastronomy',
            creatorTip: 'Best pizza!',
          },
        ],
      });

      expect(mockFrom).toHaveBeenCalledWith('trip_places');
      expect(mockUpsert).toHaveBeenCalledWith(
        [
          {
            trip_id: 'trip-1',
            location_id: 'loc-1',
            category: 'gastronomy',
            creator_tip: 'Best pizza!',
            source: 'reel_extraction',
            reel_id: 'reel-1',
          },
        ],
        { onConflict: 'trip_id,location_id' }
      );
      expect(result).toEqual(mockData);
    });

    it('should upsert places with manual source', async () => {
      const mockData = [
        {
          id: 'place-1',
          trip_id: 'trip-1',
          location_id: 'loc-1',
          category: 'activities',
          creator_tip: null,
          source: 'manual',
          reel_id: null,
          created_at: '2023-01-01',
          deleted_at: null,
        },
      ];

      mockFrom.mockReturnValue({
        upsert: mockUpsert.mockReturnValue({
          select: mockSelect.mockResolvedValue({
            data: mockData,
            error: null,
          }),
        }),
      });

      const result = await bulkSavePlaces({
        tripId: 'trip-1',
        places: [
          {
            locationId: 'loc-1',
            category: 'activities',
          },
        ],
      });

      expect(mockUpsert).toHaveBeenCalledWith(
        [
          {
            trip_id: 'trip-1',
            location_id: 'loc-1',
            category: 'activities',
            creator_tip: null,
            source: 'manual',
            reel_id: null,
          },
        ],
        { onConflict: 'trip_id,location_id' }
      );
      expect(result).toEqual(mockData);
    });
  });

  describe('listTripPlaces', () => {
    it('should list all trip places with location data', async () => {
      const mockData = [
        {
          id: 'place-1',
          trip_id: 'trip-1',
          location_id: 'loc-1',
          category: 'gastronomy',
          creator_tip: 'Best pizza!',
          source: 'reel_extraction',
          reel_id: 'reel-1',
          created_at: '2023-01-01',
          deleted_at: null,
          location: {
            name: 'Pizza Place',
            lat: 40.7128,
            lng: -74.006,
            google_place_id: 'place-123',
            category: 'restaurant',
            city: 'New York',
            country: 'USA',
            photo_url: 'https://example.com/photo.jpg',
            rating: 4.5,
            price_level: 2,
          },
        },
      ];

      mockIs.mockReturnValue({
        order: mockOrder.mockResolvedValue({
          data: mockData,
          error: null,
        }),
      });

      mockEq.mockReturnValue({
        is: mockIs,
      });

      mockSelect.mockReturnValue({
        eq: mockEq,
      });

      mockFrom.mockReturnValue({
        select: mockSelect,
      });

      const result = await listTripPlaces('trip-1');

      expect(mockFrom).toHaveBeenCalledWith('trip_places');
      expect(mockSelect).toHaveBeenCalledWith(expect.stringContaining('location:locations'));
      expect(mockEq).toHaveBeenCalledWith('trip_id', 'trip-1');
      expect(mockIs).toHaveBeenCalledWith('deleted_at', null);
      expect(result).toHaveLength(1);
      expect(result[0].location.name).toBe('Pizza Place');
    });

    it('should filter by category', async () => {
      const mockData: any[] = [];

      // Create a proper mock chain for select().eq().is().eq().order()
      const orderChain = {
        order: mockOrder.mockResolvedValue({
          data: mockData,
          error: null,
        }),
      };

      // Mock .eq('category', 'gastronomy').order()
      const eqChain2 = {
        eq: jest.fn().mockReturnValue(orderChain),
        order: mockOrder.mockResolvedValue({
          data: mockData,
          error: null,
        }),
      };

      // Mock .is('deleted_at', null).eq('category', ...)
      const isChain = {
        is: jest.fn().mockReturnValue(eqChain2),
        eq: jest.fn().mockReturnValue(orderChain),
        order: mockOrder.mockResolvedValue({
          data: mockData,
          error: null,
        }),
      };

      // Mock .eq('trip_id', 'trip-1').is(...)
      const eqChain1 = {
        eq: jest.fn().mockReturnValue(isChain),
        is: jest.fn().mockReturnValue(eqChain2),
      };

      mockSelect.mockReturnValue(eqChain1);

      mockFrom.mockReturnValue({
        select: mockSelect,
      });

      await listTripPlaces('trip-1', 'gastronomy');

      // Verify the call chain
      expect(mockFrom).toHaveBeenCalledWith('trip_places');
      expect(eqChain1.eq).toHaveBeenCalledWith('trip_id', 'trip-1');
    });
  });

  describe('deleteTripPlace', () => {
    it('should soft-delete a place', async () => {
      mockEq.mockResolvedValue({
        error: null,
      });

      mockUpdate.mockReturnValue({
        eq: mockEq,
      });

      mockFrom.mockReturnValue({
        update: mockUpdate,
      });

      await deleteTripPlace('place-1');

      expect(mockFrom).toHaveBeenCalledWith('trip_places');
      expect(mockUpdate).toHaveBeenCalledWith({
        deleted_at: expect.any(String),
      });
      expect(mockEq).toHaveBeenCalledWith('id', 'place-1');
    });

    it('should throw error on failure', async () => {
      mockEq.mockResolvedValue({
        error: { message: 'Database error' },
      });

      mockUpdate.mockReturnValue({
        eq: mockEq,
      });

      mockFrom.mockReturnValue({
        update: mockUpdate,
      });

      await expect(deleteTripPlace('place-1')).rejects.toThrow(
        'Failed to delete trip place'
      );
    });
  });
});
