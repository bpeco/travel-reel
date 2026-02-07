import './setup';
import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

// Mock expo-router
const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'itin-1' }),
  useRouter: () => mockRouter,
  Stack: {
    Screen: ({ children }: any) => children || null,
  },
}));

// Mock useItinerary hook
const mockFetchItinerary = jest.fn();
const mockConfirmItinerary = jest.fn().mockResolvedValue({ error: null });
const mockAddStop = jest.fn().mockResolvedValue({ stop: null, error: null });
const mockRemoveStop = jest.fn().mockResolvedValue({ error: null });
const mockReorderStops = jest.fn().mockResolvedValue({ error: null });
const mockUseItinerary = jest.fn();

jest.mock('../hooks/useItinerary', () => ({
  useItinerary: () => mockUseItinerary(),
}));

// Mock useAuth
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'test-user-id' } }),
}));

// Mock the api
jest.mock('../services/api', () => ({
  api: {},
}));

import ItineraryScreen from '../app/itinerary/[id]';

const mockStops = [
  {
    id: 'stop-1',
    orderIndex: 0,
    distanceToNextKm: 2.5,
    location: {
      id: 'loc-1',
      name: 'Eiffel Tower',
      lat: 48.8584,
      lng: 2.2945,
      placeId: 'ChIJ1',
      category: 'iconico',
      city: 'Paris',
      country: 'France',
    },
  },
  {
    id: 'stop-2',
    orderIndex: 1,
    distanceToNextKm: 1.2,
    location: {
      id: 'loc-2',
      name: 'Louvre Museum',
      lat: 48.8606,
      lng: 2.3376,
      placeId: 'ChIJ2',
      category: 'cultura',
      city: 'Paris',
      country: 'France',
    },
  },
  {
    id: 'stop-3',
    orderIndex: 2,
    distanceToNextKm: null,
    location: {
      id: 'loc-3',
      name: 'Cafe de Flore',
      lat: 48.854,
      lng: 2.3326,
      placeId: 'ChIJ3',
      category: 'gastronomia',
      city: 'Paris',
      country: 'France',
    },
  },
];

const mockItinerary = {
  id: 'itin-1',
  name: 'Paris Itinerary',
  status: 'draft',
  reelId: 'reel-1',
  tripId: 'trip-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  stops: mockStops,
};

describe('ItineraryScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchItinerary.mockClear();
  });

  it('should render loading state', () => {
    mockUseItinerary.mockReturnValue({
      itinerary: null,
      loading: true,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('Loading itinerary...')).toBeTruthy();
  });

  it('should render error state', () => {
    mockUseItinerary.mockReturnValue({
      itinerary: null,
      loading: false,
      error: 'Something went wrong',
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('Something went wrong')).toBeTruthy();
    expect(getByText('Go Back')).toBeTruthy();
  });

  it('should render stops list', async () => {
    mockUseItinerary.mockReturnValue({
      itinerary: mockItinerary,
      loading: false,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { getByText } = render(<ItineraryScreen />);

    await waitFor(() => {
      expect(getByText('3 of 3 stops selected')).toBeTruthy();
      expect(getByText('Eiffel Tower')).toBeTruthy();
      expect(getByText('Louvre Museum')).toBeTruthy();
      expect(getByText('Cafe de Flore')).toBeTruthy();
    });
  }, 15000);

  it('should not show distances in view mode (showDistance defaults to false)', async () => {
    mockUseItinerary.mockReturnValue({
      itinerary: mockItinerary,
      loading: false,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { queryByText } = render(<ItineraryScreen />);

    await waitFor(() => {
      expect(queryByText('2.5 km')).toBeNull();
      expect(queryByText('1.2 km')).toBeNull();
    });
  });

  it('should render Open in Google Maps button', async () => {
    mockUseItinerary.mockReturnValue({
      itinerary: mockItinerary,
      loading: false,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { getByText } = render(<ItineraryScreen />);

    await waitFor(() => {
      expect(getByText('View on Google Maps')).toBeTruthy();
    });
  });

  it('should show warning banner for 15+ stops', async () => {
    const manyStops = Array.from({ length: 16 }, (_, i) => ({
      id: `stop-${i}`,
      orderIndex: i,
      distanceToNextKm: i < 15 ? 1.0 : null,
      location: {
        id: `loc-${i}`,
        name: `Location ${i + 1}`,
        lat: 48.8 + i * 0.01,
        lng: 2.3 + i * 0.01,
        placeId: `ChIJ${i}`,
        category: 'iconico',
        city: 'Paris',
        country: 'France',
      },
    }));

    mockUseItinerary.mockReturnValue({
      itinerary: {
        ...mockItinerary,
        stops: manyStops,
      },
      loading: false,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { getByText } = render(<ItineraryScreen />);

    await waitFor(() => {
      expect(getByText('16 of 16 stops selected')).toBeTruthy();
      expect(
        getByText(/16 stops is a lot for one day/)
      ).toBeTruthy();
    });
  });

  it('should not show warning banner for fewer than 15 stops', async () => {
    mockUseItinerary.mockReturnValue({
      itinerary: mockItinerary,
      loading: false,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });

    const { queryByText } = render(<ItineraryScreen />);

    await waitFor(() => {
      expect(queryByText(/is a lot for one day/)).toBeNull();
    });
  });
});
