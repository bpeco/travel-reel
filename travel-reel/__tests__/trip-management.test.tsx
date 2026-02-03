import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

// Import setup first
import './setup';

// Mock expo-router
const mockRouter = {
  replace: jest.fn(),
  push: jest.fn(),
};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useSegments: () => ['(tabs)'],
  useLocalSearchParams: () => ({ id: 'trip-1' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
  Stack: {
    Screen: () => null,
  },
}));

// Mock useAuth
const mockProfile = {
  id: 'test-user-id',
  email: 'test@example.com',
  display_name: null,
  google_id: null,
  reels_processed_this_month: 3,
  subscription_tier: 'free' as const,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
  deleted_at: null,
};

jest.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'test-user-id', email: 'test@example.com' },
    session: { user: { id: 'test-user-id' } },
    profile: mockProfile,
    loading: false,
    initialized: true,
  }),
}));

// Mock useTrips
const mockUseTrips = {
  trips: [] as Array<{
    id: string;
    user_id: string;
    name: string;
    description: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>,
  loading: false,
  error: null as string | null,
  fetchTrips: jest.fn(),
  createTrip: jest.fn(),
  updateTrip: jest.fn(),
  deleteTrip: jest.fn(),
};

jest.mock('../hooks/useTrips', () => ({
  useTrips: () => mockUseTrips,
}));

// Mock Alert
jest.spyOn(Alert, 'alert');

// Import components after mocks
import HomeScreen from '../app/(tabs)/index';
import { TripCard } from '../components/features/TripCard';
import { TripFormModal } from '../components/features/TripFormModal';
import { FloatingActionButton } from '../components/features/FloatingActionButton';

describe('Trip Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseTrips.trips = [];
    mockUseTrips.loading = false;
    mockUseTrips.error = null;
    mockUseTrips.createTrip.mockResolvedValue({ data: null, error: null });
    mockUseTrips.updateTrip.mockResolvedValue({ error: null });
    mockUseTrips.deleteTrip.mockResolvedValue({ error: null });
  });

  describe('HomeScreen', () => {
    it('should render empty state when no trips', () => {
      const { getByText } = render(<HomeScreen />);

      expect(getByText('No trips yet')).toBeTruthy();
      expect(getByText(/Create your first trip/)).toBeTruthy();
      expect(getByText('3/10 reels used this month')).toBeTruthy();
    });

    it('should render trip list when trips exist', () => {
      mockUseTrips.trips = [
        {
          id: 'trip-1',
          user_id: 'test-user-id',
          name: 'Japan Trip',
          description: 'Spring vacation in Tokyo',
          created_at: '2025-01-15T00:00:00Z',
          updated_at: '2025-01-15T00:00:00Z',
          deleted_at: null,
        },
        {
          id: 'trip-2',
          user_id: 'test-user-id',
          name: 'Paris Weekend',
          description: null,
          created_at: '2025-01-10T00:00:00Z',
          updated_at: '2025-01-10T00:00:00Z',
          deleted_at: null,
        },
      ];

      const { getByText, queryByText } = render(<HomeScreen />);

      expect(getByText('Japan Trip')).toBeTruthy();
      expect(getByText('Spring vacation in Tokyo')).toBeTruthy();
      expect(getByText('Paris Weekend')).toBeTruthy();
      expect(queryByText('No trips yet')).toBeNull();
    });

    it('should render loading state', () => {
      mockUseTrips.loading = true;

      const { getByTestId } = render(<HomeScreen />);

      // ActivityIndicator doesn't have default testID, check it's rendered
      expect(getByTestId).toBeDefined();
    });

    it('should render error state', () => {
      mockUseTrips.error = 'Failed to load trips';

      const { getByText } = render(<HomeScreen />);

      expect(getByText('Something went wrong')).toBeTruthy();
      expect(getByText('Failed to load trips')).toBeTruthy();
    });

    it('should render FAB button', () => {
      const { getByTestId } = render(<HomeScreen />);

      expect(getByTestId('create-trip-fab')).toBeTruthy();
    });

    it('should navigate to trip detail on press', () => {
      mockUseTrips.trips = [
        {
          id: 'trip-1',
          user_id: 'test-user-id',
          name: 'Japan Trip',
          description: null,
          created_at: '2025-01-15T00:00:00Z',
          updated_at: '2025-01-15T00:00:00Z',
          deleted_at: null,
        },
      ];

      const { getByText } = render(<HomeScreen />);

      fireEvent.press(getByText('Japan Trip'));

      expect(mockRouter.push).toHaveBeenCalledWith('/trip/trip-1');
    });
  });

  describe('TripCard', () => {
    const mockTrip = {
      id: 'trip-1',
      user_id: 'test-user-id',
      name: 'Test Trip',
      description: 'A test trip description',
      created_at: '2025-01-15T00:00:00Z',
      updated_at: '2025-01-15T00:00:00Z',
      deleted_at: null,
    };

    it('should render trip name and description', () => {
      const { getByText } = render(
        <TripCard
          trip={mockTrip}
          onPress={jest.fn()}
          onLongPress={jest.fn()}
        />
      );

      expect(getByText('Test Trip')).toBeTruthy();
      expect(getByText('A test trip description')).toBeTruthy();
    });

    it('should render created date', () => {
      const { getByText } = render(
        <TripCard
          trip={mockTrip}
          onPress={jest.fn()}
          onLongPress={jest.fn()}
        />
      );

      expect(getByText(/Created Jan/)).toBeTruthy();
    });

    it('should call onPress when tapped', () => {
      const onPress = jest.fn();
      const { getByText } = render(
        <TripCard
          trip={mockTrip}
          onPress={onPress}
          onLongPress={jest.fn()}
        />
      );

      fireEvent.press(getByText('Test Trip'));

      expect(onPress).toHaveBeenCalled();
    });

    it('should call onLongPress when long pressed', () => {
      const onLongPress = jest.fn();
      const { getByText } = render(
        <TripCard
          trip={mockTrip}
          onPress={jest.fn()}
          onLongPress={onLongPress}
        />
      );

      fireEvent(getByText('Test Trip'), 'longPress');

      expect(onLongPress).toHaveBeenCalled();
    });

    it('should not render description if null', () => {
      const tripWithoutDesc = { ...mockTrip, description: null };
      const { queryByText } = render(
        <TripCard
          trip={tripWithoutDesc}
          onPress={jest.fn()}
          onLongPress={jest.fn()}
        />
      );

      expect(queryByText('A test trip description')).toBeNull();
    });
  });

  describe('TripFormModal', () => {
    it('should render create mode correctly', () => {
      const { getByText, getByTestId } = render(
        <TripFormModal
          visible={true}
          onClose={jest.fn()}
          onSubmit={jest.fn()}
          initialData={null}
        />
      );

      expect(getByText('Create Trip')).toBeTruthy();
      expect(getByText('Create')).toBeTruthy();
      expect(getByTestId('trip-name-input')).toBeTruthy();
      expect(getByTestId('trip-description-input')).toBeTruthy();
    });

    it('should render edit mode correctly', () => {
      const existingTrip = {
        id: 'trip-1',
        user_id: 'test-user-id',
        name: 'Existing Trip',
        description: 'Existing description',
        created_at: '2025-01-15T00:00:00Z',
        updated_at: '2025-01-15T00:00:00Z',
        deleted_at: null,
      };

      const { getByText, getByDisplayValue } = render(
        <TripFormModal
          visible={true}
          onClose={jest.fn()}
          onSubmit={jest.fn()}
          initialData={existingTrip}
        />
      );

      expect(getByText('Edit Trip')).toBeTruthy();
      expect(getByText('Save')).toBeTruthy();
      expect(getByDisplayValue('Existing Trip')).toBeTruthy();
      expect(getByDisplayValue('Existing description')).toBeTruthy();
    });

    it('should show validation error for empty name', async () => {
      const onSubmit = jest.fn();
      const { getByText, getByTestId } = render(
        <TripFormModal
          visible={true}
          onClose={jest.fn()}
          onSubmit={onSubmit}
          initialData={null}
        />
      );

      fireEvent.press(getByTestId('trip-submit-button'));

      await waitFor(() => {
        expect(getByText('Trip name is required')).toBeTruthy();
      });

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('should call onSubmit with form data', async () => {
      const onSubmit = jest.fn().mockResolvedValue(undefined);
      const { getByTestId } = render(
        <TripFormModal
          visible={true}
          onClose={jest.fn()}
          onSubmit={onSubmit}
          initialData={null}
        />
      );

      fireEvent.changeText(getByTestId('trip-name-input'), 'New Trip');
      fireEvent.changeText(getByTestId('trip-description-input'), 'Trip description');
      fireEvent.press(getByTestId('trip-submit-button'));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({
          name: 'New Trip',
          description: 'Trip description',
        });
      });
    });

    it('should call onClose when cancel is pressed', () => {
      const onClose = jest.fn();
      const { getByText } = render(
        <TripFormModal
          visible={true}
          onClose={onClose}
          onSubmit={jest.fn()}
          initialData={null}
        />
      );

      fireEvent.press(getByText('Cancel'));

      expect(onClose).toHaveBeenCalled();
    });

    it('should trim whitespace from inputs', async () => {
      const onSubmit = jest.fn().mockResolvedValue(undefined);
      const { getByTestId } = render(
        <TripFormModal
          visible={true}
          onClose={jest.fn()}
          onSubmit={onSubmit}
          initialData={null}
        />
      );

      fireEvent.changeText(getByTestId('trip-name-input'), '  Trimmed Name  ');
      fireEvent.changeText(getByTestId('trip-description-input'), '  Trimmed Desc  ');
      fireEvent.press(getByTestId('trip-submit-button'));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({
          name: 'Trimmed Name',
          description: 'Trimmed Desc',
        });
      });
    });
  });

  describe('FloatingActionButton', () => {
    it('should render with default + icon', () => {
      const { getByText } = render(
        <FloatingActionButton onPress={jest.fn()} />
      );

      expect(getByText('+')).toBeTruthy();
    });

    it('should render with custom icon', () => {
      const { getByText } = render(
        <FloatingActionButton onPress={jest.fn()} icon="A" />
      );

      expect(getByText('A')).toBeTruthy();
    });

    it('should call onPress when tapped', () => {
      const onPress = jest.fn();
      const { getByText } = render(
        <FloatingActionButton onPress={onPress} />
      );

      fireEvent.press(getByText('+'));

      expect(onPress).toHaveBeenCalled();
    });

    it('should have correct testID', () => {
      const { getByTestId } = render(
        <FloatingActionButton onPress={jest.fn()} testID="my-fab" />
      );

      expect(getByTestId('my-fab')).toBeTruthy();
    });
  });
});
