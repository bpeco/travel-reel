import './setup';
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import ItineraryScreen from '../app/itinerary/[id]';
import { PendingStop, PendingDay, PendingReelData } from '../contexts/PendingItineraryContext';

// --- Mocks ---

const mockRouter = { back: jest.fn(), replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ children }: any) => children || null,
  },
  useLocalSearchParams: jest.fn(() => ({ id: 'new', tripId: 'trip-1' })),
  useRouter: jest.fn(() => mockRouter),
}));

jest.mock('../hooks/useItinerary', () => ({
  useItinerary: () => ({
    itinerary: null,
    loading: false,
    error: null,
    fetchItinerary: jest.fn(),
    addStop: jest.fn(),
    removeStop: jest.fn(),
    reorderStops: jest.fn(),
  }),
}));

jest.mock('../hooks/useChat', () => ({
  useChat: () => ({
    messages: [],
    loading: false,
    sessionId: null,
    pendingActions: [],
    tripContext: null,
    sendMessage: jest.fn(),
    confirmActions: jest.fn(),
    dismissPendingActions: jest.fn(),
    setTripContext: jest.fn(),
    clearChat: jest.fn(),
  }),
}));

jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

const mockClearPending = jest.fn();
const mockUpdateDayStops = jest.fn();

// Shared stop factories
const makeStop = (id: string, name: string, orderIndex: number): PendingStop => ({
  tempId: id,
  orderIndex,
  distanceToNextKm: null,
  userNotes: null,
  locationId: `loc-${id}`,
  location: {
    id: `loc-${id}`,
    name,
    lat: 48.85 + orderIndex * 0.01,
    lng: 2.29 + orderIndex * 0.01,
    placeId: `place-${id}`,
    category: 'iconico',
    city: 'Paris',
    country: 'France',
  },
});

const day1Stops = [
  makeStop('d1-stop-1', 'Eiffel Tower', 0),
  makeStop('d1-stop-2', 'Louvre Museum', 1),
];

const day2Stops = [
  makeStop('d2-stop-1', 'Sacre Coeur', 0),
  makeStop('d2-stop-2', 'Montmartre', 1),
  makeStop('d2-stop-3', 'Moulin Rouge', 2),
];

const days: PendingDay[] = [
  {
    dayNumber: 1,
    name: 'Day 1',
    plannedDate: null,
    stops: day1Stops,
  },
  {
    dayNumber: 2,
    name: 'Day 2',
    plannedDate: null,
    stops: day2Stops,
  },
];

const multiDayPendingReel: PendingReelData = {
  reelType: 'multi-day',
  tripId: 'trip-1',
  reelId: 'reel-1',
  tripName: 'Paris Trip',
  itineraryName: 'Paris Multi-Day',
  days,
};

let mockCurrentPendingReel: PendingReelData | null = multiDayPendingReel;

jest.mock('../contexts/PendingItineraryContext', () => ({
  usePendingItinerary: () => ({
    pendingReel: mockCurrentPendingReel,
    setPendingReel: jest.fn(),
    clearPending: mockClearPending,
    updateDayStops: mockUpdateDayStops,
  }),
}));

const mockConfirmItinerary = jest.fn();
jest.mock('../services/api', () => ({
  api: {
    confirmNewItinerary: (...args: any[]) => mockConfirmItinerary(...args),
  },
}));

jest.spyOn(Alert, 'alert');

describe('Itinerary Creation - Multi-Day', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentPendingReel = multiDayPendingReel;
  });

  it('renders CollapsibleDayCards for multi-day reel', () => {
    const { getAllByText } = render(<ItineraryScreen />);

    // "Day 1" appears in badge and itinerary name, "Day 2" likewise
    expect(getAllByText('Day 1').length).toBeGreaterThanOrEqual(1);
    expect(getAllByText('Day 2').length).toBeGreaterThanOrEqual(1);
  });

  it('shows itinerary name as title for multi-day', () => {
    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('Paris Multi-Day')).toBeTruthy();
  });

  it('shows all stops ready in confirm banner', () => {
    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('5 of 5 stops ready')).toBeTruthy();
  });

  it('first day is expanded by default', () => {
    const { getByText } = render(<ItineraryScreen />);
    // Day 1 stops should be visible (expanded)
    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
  });

  it('toggles day checkbox unchecks all stops in that day', () => {
    const { getByTestId, getByText } = render(<ItineraryScreen />);

    // Uncheck Day 1 (2 stops)
    fireEvent.press(getByTestId('day-1-checkbox'));

    // Banner should now show 3 of 5 stops ready (Day 2's 3 stops remain)
    expect(getByText('3 of 5 stops ready')).toBeTruthy();
  });
});

// --- Single-Day Creation ---

const singleDayPendingReel: PendingReelData = {
  reelType: 'single-day',
  tripId: 'trip-1',
  reelId: 'reel-1',
  tripName: 'Paris Trip',
  itineraryName: 'Paris Day 1',
  days: [
    {
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        makeStop('s-stop-1', 'Eiffel Tower', 0),
        makeStop('s-stop-2', 'Louvre Museum', 1),
      ],
    },
  ],
};

describe('Itinerary Creation - Single-Day', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentPendingReel = singleDayPendingReel;
  });

  it('renders StopCards with checkboxes for single-day', () => {
    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
  });

  it('shows stops ready in confirm banner', () => {
    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('2 of 2 stops ready')).toBeTruthy();
  });
});

// --- Destination Guide Creation ---

const destGuidePendingReel: PendingReelData = {
  reelType: 'destination-guide',
  tripId: 'trip-1',
  reelId: 'reel-1',
  tripName: 'Europe Trip',
  itineraryName: 'Europe Guide',
  days: [
    {
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        {
          ...makeStop('dg-stop-1', 'Rome', 0),
          suggestedDays: 3,
          highlights: ['Colosseum', 'Vatican'],
        },
        {
          ...makeStop('dg-stop-2', 'Barcelona', 1),
          suggestedDays: 2,
          highlights: ['Sagrada Familia'],
        },
      ],
    },
  ],
};

describe('Itinerary Creation - Destination Guide', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentPendingReel = destGuidePendingReel;
  });

  it('renders CityStopCards with checkboxes for dest-guide', () => {
    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('Rome')).toBeTruthy();
    expect(getByText('Barcelona')).toBeTruthy();
  });

  it('shows stops ready in confirm banner', () => {
    const { getByText } = render(<ItineraryScreen />);
    expect(getByText('2 of 2 stops ready')).toBeTruthy();
  });
});
