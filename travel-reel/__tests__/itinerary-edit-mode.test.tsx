import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import ItineraryScreen from '../app/itinerary/[id]';
import { useItinerary } from '../hooks/useItinerary';
import { ItineraryResponse, ItineraryStop } from '../types/api.types';

// Capture the options passed to Stack.Screen so we can invoke headerRight
let capturedOptions: any = {};

jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: any) => {
      capturedOptions = options;
      return null;
    },
  },
  useLocalSearchParams: jest.fn(() => ({ id: 'test-itinerary-id', tripId: 'test-trip-id' })),
  useRouter: jest.fn(() => ({
    back: jest.fn(),
    replace: jest.fn(),
  })),
}));

jest.mock('../hooks/useItinerary');

// Mock Google Places API fetch
const mockFetchFn = jest.fn();
global.fetch = mockFetchFn;

jest.spyOn(Alert, 'alert');

const makeStop = (id: string, name: string, orderIndex: number): ItineraryStop => ({
  id,
  orderIndex,
  distanceToNextKm: orderIndex === 0 ? 1.5 : null,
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

const mockStops = [
  makeStop('stop-1', 'Eiffel Tower', 0),
  makeStop('stop-2', 'Louvre Museum', 1),
  makeStop('stop-3', 'Arc de Triomphe', 2),
];

const mockItinerary: ItineraryResponse = {
  id: 'test-itinerary-id',
  name: 'Test Itinerary',
  status: 'confirmed',
  reelId: 'test-reel-id',
  tripId: 'test-trip-id',
  createdAt: '2024-01-01T00:00:00Z',
  plannedDate: '2024-02-15',
  stops: mockStops,
};

/**
 * Helper: Triggers edit mode by extracting the onPress from headerRight.
 * The headerRight closure captures enterEditMode from the ItineraryScreen component,
 * so calling its onPress updates the component state.
 */
function triggerEditMode() {
  const headerRightElement = capturedOptions.headerRight?.();
  if (headerRightElement) {
    act(() => {
      headerRightElement.props.onPress();
    });
  }
}

describe('Itinerary Edit Mode', () => {
  const mockFetchItinerary = jest.fn();
  const mockConfirmItinerary = jest.fn();
  const mockAddStop = jest.fn();
  const mockRemoveStop = jest.fn();
  const mockReorderStops = jest.fn();

  function setupMocks(itinerary: ItineraryResponse | null = mockItinerary) {
    (useItinerary as jest.Mock).mockReturnValue({
      itinerary,
      loading: false,
      error: null,
      fetchItinerary: mockFetchItinerary,
      confirmItinerary: mockConfirmItinerary,
      addStop: mockAddStop,
      removeStop: mockRemoveStop,
      reorderStops: mockReorderStops,
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    capturedOptions = {};
    setupMocks();

    mockFetchFn.mockResolvedValue({
      ok: true,
      json: async () => ({
        location: { latitude: 48.87, longitude: 2.30 },
        types: ['tourist_attraction'],
        addressComponents: [
          { types: ['locality'], longText: 'Paris' },
          { types: ['country'], longText: 'France' },
        ],
      }),
    });

    process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY = 'test-api-key';
  });

  // --- View mode tests ---

  it('renders stops in view mode with Google Maps button', () => {
    const { getByText } = render(<ItineraryScreen />);

    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
    expect(getByText('Arc de Triomphe')).toBeTruthy();
    expect(getByText('View on Google Maps')).toBeTruthy();
  });

  it('shows Edit button via headerRight for confirmed itineraries', () => {
    render(<ItineraryScreen />);

    expect(capturedOptions.headerRight).toBeDefined();
    const element = capturedOptions.headerRight();
    expect(element).toBeTruthy();
  });

  it('does NOT show Edit button for draft itineraries', () => {
    setupMocks({ ...mockItinerary, status: 'draft' });
    render(<ItineraryScreen />);

    const element = capturedOptions.headerRight();
    expect(element).toBeUndefined();
  });

  it('does not show Save/Cancel/Add Stop buttons in view mode', () => {
    const { queryByText } = render(<ItineraryScreen />);

    expect(queryByText('Save')).toBeNull();
    expect(queryByText('Cancel')).toBeNull();
    expect(queryByText('Add Stop')).toBeNull();
  });

  it('fetches itinerary on mount', () => {
    render(<ItineraryScreen />);
    expect(mockFetchItinerary).toHaveBeenCalledWith('test-itinerary-id');
  });

  // --- Edit mode entry ---

  it('enters edit mode and shows Save/Cancel/Add Stop buttons', () => {
    const { getByText, queryByText } = render(<ItineraryScreen />);

    triggerEditMode();

    expect(getByText('Save')).toBeTruthy();
    expect(getByText('Cancel')).toBeTruthy();
    expect(getByText('Add Stop')).toBeTruthy();
    expect(queryByText('View on Google Maps')).toBeNull();
  });

  it('still shows all stops in edit mode', () => {
    const { getByText } = render(<ItineraryScreen />);

    triggerEditMode();

    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
    expect(getByText('Arc de Triomphe')).toBeTruthy();
  });

  it('hides Edit button from header while in edit mode', () => {
    render(<ItineraryScreen />);

    triggerEditMode();

    const element = capturedOptions.headerRight();
    expect(element).toBeUndefined();
  });

  // --- Cancel ---

  it('exits edit mode on Cancel and restores view mode', () => {
    const { getByText, queryByText } = render(<ItineraryScreen />);

    triggerEditMode();
    expect(getByText('Save')).toBeTruthy();

    fireEvent.press(getByText('Cancel'));

    expect(getByText('View on Google Maps')).toBeTruthy();
    expect(queryByText('Save')).toBeNull();
    expect(queryByText('Add Stop')).toBeNull();
  });

  it('does not call any backend APIs when cancelling', () => {
    const { getByText } = render(<ItineraryScreen />);

    triggerEditMode();
    fireEvent.press(getByText('Cancel'));

    expect(mockRemoveStop).not.toHaveBeenCalled();
    expect(mockReorderStops).not.toHaveBeenCalled();
    expect(mockAddStop).not.toHaveBeenCalled();
  });

  // --- Save flow ---

  it('calls reorderStops with current stop IDs on save', async () => {
    mockReorderStops.mockResolvedValue({ error: null });
    mockFetchItinerary.mockResolvedValue(undefined);

    const { getByText } = render(<ItineraryScreen />);

    triggerEditMode();

    await act(async () => {
      fireEvent.press(getByText('Save'));
    });

    expect(mockReorderStops).toHaveBeenCalledWith(
      'test-itinerary-id',
      ['stop-1', 'stop-2', 'stop-3']
    );
  });

  it('refreshes itinerary data after successful save', async () => {
    mockReorderStops.mockResolvedValue({ error: null });
    mockFetchItinerary.mockResolvedValue(undefined);

    const { getByText } = render(<ItineraryScreen />);

    triggerEditMode();

    await act(async () => {
      fireEvent.press(getByText('Save'));
    });

    // Once on mount + once after save
    expect(mockFetchItinerary).toHaveBeenCalledTimes(2);
    expect(mockFetchItinerary).toHaveBeenLastCalledWith('test-itinerary-id');
  });

  it('exits edit mode after successful save', async () => {
    mockReorderStops.mockResolvedValue({ error: null });
    mockFetchItinerary.mockResolvedValue(undefined);

    const { getByText, queryByText } = render(<ItineraryScreen />);

    triggerEditMode();

    await act(async () => {
      fireEvent.press(getByText('Save'));
    });

    await waitFor(() => {
      expect(getByText('View on Google Maps')).toBeTruthy();
    });
    expect(queryByText('Add Stop')).toBeNull();
  });

  it('shows error alert when reorderStops fails', async () => {
    mockReorderStops.mockResolvedValue({ error: 'Reorder failed' });

    const { getByText } = render(<ItineraryScreen />);

    triggerEditMode();

    await act(async () => {
      fireEvent.press(getByText('Save'));
    });

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Reorder failed');
  });

  it('stays in edit mode if save fails', async () => {
    mockReorderStops.mockResolvedValue({ error: 'Reorder failed' });

    const { getByText, queryByText } = render(<ItineraryScreen />);

    triggerEditMode();

    await act(async () => {
      fireEvent.press(getByText('Save'));
    });

    expect(getByText('Save')).toBeTruthy();
    expect(getByText('Cancel')).toBeTruthy();
    expect(queryByText('View on Google Maps')).toBeNull();
  });

  // --- Add Stop ---

  it('opens search modal when Add Stop is pressed', () => {
    const { getByText } = render(<ItineraryScreen />);

    triggerEditMode();
    fireEvent.press(getByText('Add Stop'));

    // SearchLocationModal renders a Modal with "Add Location" title
    expect(getByText('Add Location')).toBeTruthy();
  });
});
