import '../setup';
import { getUserTripsTool } from '../../src/agent/tools/get-user-trips';
import { getTripDetailsTool } from '../../src/agent/tools/get-trip-details';
import { getItineraryDetailsTool } from '../../src/agent/tools/get-itinerary-details';
import { searchNearbyPlacesTool } from '../../src/agent/tools/search-nearby-places';
import { addStopTool } from '../../src/agent/tools/add-stop';
import { removeStopTool } from '../../src/agent/tools/remove-stop';

// Mock Supabase
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockIs = jest.fn();
const mockOrder = jest.fn();
const mockSingle = jest.fn();
const mockMaybeSingle = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          is: jest.fn(() => ({
            order: jest.fn(() => ({
              data: [
                {
                  id: 'trip-1',
                  name: 'Florence Trip',
                  description: 'A lovely trip',
                  destination: 'Florence, Italy',
                  created_at: '2024-01-01T00:00:00Z',
                },
              ],
              error: null,
            })),
          })),
          eq: jest.fn(() => ({
            is: jest.fn(() => ({
              data: [],
              error: null,
            })),
          })),
        })),
        count: 'exact',
        head: true,
      })),
    })),
  })),
}));

// Mock itinerary service
jest.mock('../../src/services/itinerary.service', () => ({
  getItinerariesForTrip: jest.fn().mockResolvedValue([
    { id: 'itin-1', name: 'Florence Itinerary', status: 'draft', createdAt: '2024-01-01', reelId: null },
  ]),
  getItinerary: jest.fn().mockResolvedValue({
    id: 'itin-1',
    name: 'Florence Itinerary',
    status: 'draft',
    stops: [
      {
        id: 'stop-1',
        orderIndex: 0,
        distanceToNextKm: 1.5,
        location: { id: 'loc-1', name: 'Duomo', lat: 43.77, lng: 11.26, placeId: 'abc', category: 'landmark' },
      },
    ],
  }),
  validateItineraryOwnership: jest.fn().mockResolvedValue({ valid: true, tripId: 'trip-1' }),
  validateStopInItinerary: jest.fn().mockResolvedValue({ valid: true }),
}));

// Mock places service
jest.mock('../../src/services/places.service', () => ({
  searchPlaces: jest.fn().mockResolvedValue([
    { name: 'Trattoria Mario', lat: 43.77, lng: 11.25, placeId: 'xyz', category: 'gastronomia', city: 'Florence', country: 'Italy' },
  ]),
  geocodeLocation: jest.fn(),
}));

const config = { configurable: { userId: '550e8400-e29b-41d4-a716-446655440000' } };

// Valid UUID constants for testing
const VALID_TRIP_ID = '550e8400-e29b-41d4-a716-446655440001';
const VALID_ITINERARY_ID = '550e8400-e29b-41d4-a716-446655440002';
const VALID_STOP_ID = '550e8400-e29b-41d4-a716-446655440003';

const { validateItineraryOwnership, validateStopInItinerary } = require('../../src/services/itinerary.service');

describe('Agent Tools', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset defaults
    validateItineraryOwnership.mockResolvedValue({ valid: true, tripId: 'trip-1' });
    validateStopInItinerary.mockResolvedValue({ valid: true });
  });

  describe('addStopTool', () => {
    it('should return pending action JSON when itinerary is valid', async () => {
      const result = await addStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, placeName: 'Trattoria Mario', placeId: 'xyz' },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.__pending_action__).toBe(true);
      expect(parsed.type).toBe('add_stop');
      expect(parsed.params.placeName).toBe('Trattoria Mario');
      expect(validateItineraryOwnership).toHaveBeenCalledWith(
        VALID_ITINERARY_ID,
        '550e8400-e29b-41d4-a716-446655440000'
      );
    });

    it('should return error when itinerary is not found', async () => {
      validateItineraryOwnership.mockResolvedValue({
        valid: false,
        error: `Itinerary not found for ID "${VALID_ITINERARY_ID}". Use get_trip_details to find valid itinerary IDs.`,
      });

      const result = await addStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, placeName: 'Trattoria Mario', placeId: 'xyz' },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.error).toContain('Itinerary not found');
      expect(parsed.__pending_action__).toBeUndefined();
    });

    it('should return error when userId is missing', async () => {
      const result = await addStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, placeName: 'Trattoria Mario', placeId: 'xyz' },
        { configurable: {} }
      );
      const parsed = JSON.parse(result);
      expect(parsed.error).toBe('User not authenticated');
    });

    it('should include position in pending action when provided', async () => {
      const result = await addStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, placeName: 'Trattoria Mario', placeId: 'xyz', position: 1 },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.__pending_action__).toBe(true);
      expect(parsed.params.position).toBe(1);
      expect(parsed.description).toContain('position 2');
    });

    it('should append to end when position is not provided', async () => {
      const result = await addStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, placeName: 'Trattoria Mario', placeId: 'xyz' },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.__pending_action__).toBe(true);
      expect(parsed.params.position).toBeUndefined();
      expect(parsed.description).toContain('end of the itinerary');
    });
  });

  describe('removeStopTool', () => {
    it('should return pending action JSON when itinerary and stop are valid', async () => {
      const result = await removeStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, stopId: VALID_STOP_ID, stopName: 'Duomo' },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.__pending_action__).toBe(true);
      expect(parsed.type).toBe('remove_stop');
      expect(parsed.params.stopId).toBe(VALID_STOP_ID);
      expect(validateItineraryOwnership).toHaveBeenCalledWith(
        VALID_ITINERARY_ID,
        '550e8400-e29b-41d4-a716-446655440000'
      );
      expect(validateStopInItinerary).toHaveBeenCalledWith(
        VALID_STOP_ID,
        VALID_ITINERARY_ID
      );
    });

    it('should return error when itinerary is not found', async () => {
      validateItineraryOwnership.mockResolvedValue({
        valid: false,
        error: `Itinerary not found for ID "${VALID_ITINERARY_ID}". Use get_trip_details to find valid itinerary IDs.`,
      });

      const result = await removeStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, stopId: VALID_STOP_ID, stopName: 'Duomo' },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.error).toContain('Itinerary not found');
      expect(parsed.__pending_action__).toBeUndefined();
    });

    it('should return error when stop is not found in itinerary', async () => {
      validateStopInItinerary.mockResolvedValue({
        valid: false,
        error: `Stop not found for ID "${VALID_STOP_ID}" in this itinerary. Use get_itinerary_details to find valid stop IDs.`,
      });

      const result = await removeStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, stopId: VALID_STOP_ID, stopName: 'Duomo' },
        config
      );
      const parsed = JSON.parse(result);
      expect(parsed.error).toContain('Stop not found');
      expect(parsed.__pending_action__).toBeUndefined();
    });

    it('should return error when userId is missing', async () => {
      const result = await removeStopTool.invoke(
        { itineraryId: VALID_ITINERARY_ID, stopId: VALID_STOP_ID, stopName: 'Duomo' },
        { configurable: {} }
      );
      const parsed = JSON.parse(result);
      expect(parsed.error).toBe('User not authenticated');
    });
  });

  describe('getTripDetailsTool', () => {
    it('should call getItinerariesForTrip with correct params', async () => {
      const { getItinerariesForTrip } = require('../../src/services/itinerary.service');
      const result = await getTripDetailsTool.invoke(
        { tripId: VALID_TRIP_ID },
        config
      );
      expect(getItinerariesForTrip).toHaveBeenCalledWith(VALID_TRIP_ID, '550e8400-e29b-41d4-a716-446655440000');
      const parsed = JSON.parse(result);
      expect(parsed.itineraries).toHaveLength(1);
    });

    it('should return error when userId is missing', async () => {
      const result = await getTripDetailsTool.invoke(
        { tripId: VALID_TRIP_ID },
        { configurable: {} }
      );
      const parsed = JSON.parse(result);
      expect(parsed.error).toBeDefined();
    });
  });

  describe('getItineraryDetailsTool', () => {
    it('should call getItinerary with correct params', async () => {
      const { getItinerary } = require('../../src/services/itinerary.service');
      const result = await getItineraryDetailsTool.invoke(
        { itineraryId: VALID_ITINERARY_ID },
        config
      );
      expect(getItinerary).toHaveBeenCalledWith(VALID_ITINERARY_ID, '550e8400-e29b-41d4-a716-446655440000');
      const parsed = JSON.parse(result);
      expect(parsed.itinerary.stops).toHaveLength(1);
    });
  });

  describe('searchNearbyPlacesTool', () => {
    it('should call searchPlaces with query', async () => {
      const { searchPlaces } = require('../../src/services/places.service');
      const result = await searchNearbyPlacesTool.invoke(
        { query: 'restaurants near Duomo Florence', maxResults: 3 },
        config
      );
      expect(searchPlaces).toHaveBeenCalledWith('restaurants near Duomo Florence', 3);
      const parsed = JSON.parse(result);
      expect(parsed.places).toHaveLength(1);
    });
  });
});
