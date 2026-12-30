import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useTrips } from '../hooks/useTrips';

// Import setup to ensure mocks are registered
import './setup';

// Mock the useAuth hook
const mockUser = { id: 'test-user-id', email: 'test@example.com' };
jest.mock('../hooks/useAuth', () => ({
  useAuth: jest.fn(() => ({
    user: mockUser,
    session: { user: mockUser },
    profile: null,
    loading: false,
    initialized: true,
  })),
}));

// Create mock functions for the trips table
const mockTripsSelect = jest.fn();
const mockTripsInsert = jest.fn();
const mockTripsUpdate = jest.fn();
const mockTripsOrder = jest.fn();
const mockTripsEq = jest.fn();
const mockTripsSingle = jest.fn();
const mockTripsIs = jest.fn();

// Setup mock chain for supabase.from('trips')
const mockTripsFrom = {
  select: mockTripsSelect,
  insert: mockTripsInsert,
  update: mockTripsUpdate,
  order: mockTripsOrder,
  eq: mockTripsEq,
  single: mockTripsSingle,
  is: mockTripsIs,
};

// Create mock chain for itineraries table
const mockItinerariesSelect = jest.fn();
const mockItinerariesEq = jest.fn();
const mockItinerariesIs = jest.fn();

const mockItinerariesFrom = {
  select: mockItinerariesSelect,
  eq: mockItinerariesEq,
  is: mockItinerariesIs,
};

mockItinerariesSelect.mockReturnValue(mockItinerariesFrom);
mockItinerariesEq.mockReturnValue(mockItinerariesFrom);
mockItinerariesIs.mockReturnValue(mockItinerariesFrom);

// Create mock chain for stops table
const mockStopsSelect = jest.fn();
const mockStopsIn = jest.fn();
const mockStopsIs = jest.fn();

const mockStopsFrom = {
  select: mockStopsSelect,
  in: mockStopsIn,
  is: mockStopsIs,
};

mockStopsSelect.mockReturnValue(mockStopsFrom);
mockStopsIn.mockReturnValue(mockStopsFrom);
mockStopsIs.mockReturnValue(mockStopsFrom);

// Create mock chain for reels table
const mockReelsSelect = jest.fn();
const mockReelsIn = jest.fn();
const mockReelsIs = jest.fn();
const mockReelsEq = jest.fn();

const mockReelsFrom = {
  select: mockReelsSelect,
  in: mockReelsIn,
  is: mockReelsIs,
  eq: mockReelsEq,
};

mockReelsSelect.mockReturnValue(mockReelsFrom);
mockReelsIn.mockReturnValue(mockReelsFrom);
mockReelsIs.mockReturnValue(mockReelsFrom);
mockReelsEq.mockReturnValue(mockReelsFrom);

// Make each method return the chain for method chaining
mockTripsSelect.mockReturnValue(mockTripsFrom);
mockTripsInsert.mockReturnValue(mockTripsFrom);
mockTripsUpdate.mockReturnValue(mockTripsFrom);
mockTripsOrder.mockReturnValue(mockTripsFrom);
mockTripsEq.mockReturnValue(mockTripsFrom);
mockTripsIs.mockReturnValue(mockTripsFrom);

// Mock supabase
jest.mock('../services/supabase', () => ({
  supabase: {
    from: jest.fn((table: string) => {
      if (table === 'trips') {
        return mockTripsFrom;
      }
      if (table === 'itineraries') {
        return mockItinerariesFrom;
      }
      if (table === 'stops') {
        return mockStopsFrom;
      }
      if (table === 'trip_reels') {
        return mockReelsFrom;
      }
      return {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: null, error: null }),
      };
    }),
  },
}));

describe('useTrips hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default: empty trips array
    mockTripsOrder.mockResolvedValue({ data: [], error: null });

    // Default: itineraries query returns empty
    mockItinerariesIs.mockResolvedValue({ data: [], error: null });

    // Default: stops count returns 0
    mockStopsIs.mockResolvedValue({ count: 0, error: null });

    // Default: reels count returns 0
    mockReelsEq.mockResolvedValue({ count: 0, error: null });
  });

  describe('fetchTrips', () => {
    it('should fetch trips and update state', async () => {
      const mockTrips = [
        {
          id: 'trip-1',
          user_id: 'test-user-id',
          name: 'Japan Trip',
          description: 'Spring vacation',
          itineraries: [{ count: 2 }],
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
          deleted_at: null,
        },
        {
          id: 'trip-2',
          user_id: 'test-user-id',
          name: 'Paris Weekend',
          description: null,
          itineraries: [{ count: 1 }],
          created_at: '2025-01-02T00:00:00Z',
          updated_at: '2025-01-02T00:00:00Z',
          deleted_at: null,
        },
      ];

      mockTripsOrder.mockResolvedValueOnce({ data: mockTrips, error: null });
      mockItinerariesIs.mockResolvedValue({ data: [{ id: 'itin-1' }], error: null });
      mockStopsIs.mockResolvedValue({ count: 5, error: null });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.trips).toEqual(mockTrips);
      expect(result.current.error).toBeNull();
    });

    it('should handle fetch errors', async () => {
      mockTripsOrder.mockResolvedValueOnce({
        data: null,
        error: { message: 'Database error' },
      });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.trips).toEqual([]);
      expect(result.current.error).toBe('Database error');
    });

    it('should return empty array when no trips exist', async () => {
      mockTripsOrder.mockResolvedValueOnce({ data: [], error: null });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.trips).toEqual([]);
      expect(result.current.error).toBeNull();
    });
  });

  describe('createTrip', () => {
    it('should create a new trip and add to state', async () => {
      const newTrip = {
        id: 'new-trip-id',
        user_id: 'test-user-id',
        name: 'New Trip',
        description: 'My new trip',
        created_at: '2025-01-03T00:00:00Z',
        updated_at: '2025-01-03T00:00:00Z',
        deleted_at: null,
      };

      mockTripsSingle.mockResolvedValueOnce({ data: newTrip, error: null });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const { data, error } = await result.current.createTrip({
          name: 'New Trip',
          description: 'My new trip',
        });

        expect(data).toEqual({ ...newTrip, itineraries: [{ count: 0 }] });
        expect(error).toBeNull();
      });

      expect(result.current.trips).toContainEqual({ ...newTrip, itineraries: [{ count: 0 }] });
    });

    it('should handle create errors', async () => {
      mockTripsSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'Insert failed' },
      });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const { data, error } = await result.current.createTrip({
          name: 'New Trip',
        });

        expect(data).toBeNull();
        expect(error).toBe('Insert failed');
      });
    });
  });

  describe('updateTrip', () => {
    it('should update trip and modify state', async () => {
      const existingTrip = {
        id: 'trip-1',
        user_id: 'test-user-id',
        name: 'Old Name',
        description: 'Old description',
        itineraries: [{ count: 0 }],
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        deleted_at: null,
      };

      mockTripsOrder.mockResolvedValueOnce({ data: [existingTrip], error: null });
      mockTripsEq.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.trips).toHaveLength(1);
      });

      await act(async () => {
        const { error } = await result.current.updateTrip('trip-1', {
          name: 'New Name',
          description: 'New description',
        });

        expect(error).toBeNull();
      });

      expect(result.current.trips[0].name).toBe('New Name');
      expect(result.current.trips[0].description).toBe('New description');
    });

    it('should handle update errors', async () => {
      mockTripsEq.mockResolvedValueOnce({
        error: { message: 'Update failed' },
      });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const { error } = await result.current.updateTrip('trip-1', {
          name: 'New Name',
        });

        expect(error).toBe('Update failed');
      });
    });
  });

  describe('deleteTrip', () => {
    it('should soft delete trip and remove from state', async () => {
      const existingTrip = {
        id: 'trip-1',
        user_id: 'test-user-id',
        name: 'Trip to Delete',
        description: null,
        itineraries: [{ count: 0 }],
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        deleted_at: null,
      };

      mockTripsOrder.mockResolvedValueOnce({ data: [existingTrip], error: null });
      mockTripsEq.mockResolvedValueOnce({ error: null });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.trips).toHaveLength(1);
      });

      await act(async () => {
        const { error } = await result.current.deleteTrip('trip-1');
        expect(error).toBeNull();
      });

      expect(result.current.trips).toHaveLength(0);
    });

    it('should handle delete errors', async () => {
      const existingTrip = {
        id: 'trip-1',
        user_id: 'test-user-id',
        name: 'Trip',
        description: null,
        itineraries: [{ count: 0 }],
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        deleted_at: null,
      };

      mockTripsOrder.mockResolvedValueOnce({ data: [existingTrip], error: null });
      mockTripsEq.mockResolvedValueOnce({
        error: { message: 'Delete failed' },
      });

      const { result } = renderHook(() => useTrips());

      await waitFor(() => {
        expect(result.current.trips).toHaveLength(1);
      });

      await act(async () => {
        const { error } = await result.current.deleteTrip('trip-1');
        expect(error).toBe('Delete failed');
      });

      // Trip should still be in state if delete failed
      expect(result.current.trips).toHaveLength(1);
    });
  });
});

describe('useTrips hook - unauthenticated', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Mock unauthenticated state
    const useAuthMock = require('../hooks/useAuth');
    useAuthMock.useAuth.mockReturnValue({
      user: null,
      session: null,
      profile: null,
      loading: false,
      initialized: true,
    });
  });

  it('should return empty trips when user is not authenticated', async () => {
    const { result } = renderHook(() => useTrips());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.trips).toEqual([]);
  });

  it('should return error when trying to create trip without auth', async () => {
    const { result } = renderHook(() => useTrips());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      const { data, error } = await result.current.createTrip({ name: 'Test' });
      expect(data).toBeNull();
      expect(error).toBe('User not authenticated');
    });
  });
});
