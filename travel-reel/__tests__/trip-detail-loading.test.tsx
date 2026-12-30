import React from 'react';
import { render, act } from '@testing-library/react-native';

import { mockSupabaseFrom } from './setup';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'trip-1' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

const mockUser = { id: 'user-1', email: 'test@example.com' };
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

const mockGetItineraries = jest.fn();
const mockGetPlaces = jest.fn();
jest.mock('../services/api', () => ({
  api: {
    getItinerariesForTrip: (...args: unknown[]) => mockGetItineraries(...args),
    getTripPlaces: (...args: unknown[]) => mockGetPlaces(...args),
  },
}));

import TripDetailScreen from '../app/trip/[id]';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const itinerary = {
  id: 'it-1', name: 'Three days in Rome', status: 'confirmed', createdAt: '2026-01-01',
  reelId: null, dayCount: 3, categories: ['culture'], stopCount: 5,
};

describe('TripDetailScreen loading', () => {
  it('requests everything at once and shows each part as it arrives', async () => {
    const trip = deferred<unknown>();
    const itineraries = deferred<unknown>();
    const places = deferred<unknown>();
    mockSupabaseFrom.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      single: jest.fn(() => trip.promise),
    });
    mockGetItineraries.mockReturnValue(itineraries.promise);
    mockGetPlaces.mockReturnValue(places.promise);

    const { queryByText } = render(<TripDetailScreen />);
    expect(mockSupabaseFrom).toHaveBeenCalledTimes(1);
    expect(mockGetItineraries).toHaveBeenCalledTimes(1);
    expect(mockGetPlaces).toHaveBeenCalledTimes(1);

    await act(async () => {
      trip.resolve({ data: { id: 'trip-1', name: 'Summer trip', destination: 'Italy' }, error: null });
    });
    expect(queryByText('Summer trip')).toBeTruthy();
    expect(queryByText('No itineraries yet')).toBeNull();

    await act(async () => {
      itineraries.resolve({ data: { itineraries: [itinerary] }, error: null });
    });
    expect(queryByText('Three days in Rome')).toBeTruthy();
    expect(mockGetPlaces).toHaveBeenCalledTimes(1);
  });

  it('shows the empty state when the trip has no itineraries', async () => {
    mockSupabaseFrom.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: 'trip-1', name: 'Italy' }, error: null }),
    });
    mockGetItineraries.mockResolvedValue({ data: { itineraries: [] }, error: null });
    mockGetPlaces.mockResolvedValue({ data: { places: [] }, error: null });

    const { findByText } = render(<TripDetailScreen />);
    expect(await findByText('No itineraries yet')).toBeTruthy();
  });
});
