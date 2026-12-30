import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { TripPickerModal } from '../components/features/TripPickerModal';
import { Trip } from '../types/database.types';

// Mock useTrips hook
const mockUseTrips = jest.fn();
const mockFetchTrips = jest.fn();
jest.mock('../hooks/useTrips', () => ({
  useTrips: () => ({ fetchTrips: mockFetchTrips, ...mockUseTrips() }),
}));

// Mock expo-linear-gradient
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: 'LinearGradient',
}));

describe('TripPickerModal', () => {
  const mockOnSelect = jest.fn();
  const mockOnClose = jest.fn();
  const mockOnCreateNew = jest.fn();

  const defaultProps = {
    visible: true,
    onSelect: mockOnSelect,
    onClose: mockOnClose,
    onCreateNew: mockOnCreateNew,
  };

  const mockTrips: Trip[] = [
    {
      id: 'trip-1',
      name: 'Paris Adventure',
      destination: 'Paris, France',
      user_id: 'user-1',
      description: null,
      cover_image: null,
      start_date: '2024-06-01',
      end_date: null,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
      deleted_at: null,
    },
    {
      id: 'trip-2',
      name: 'Tokyo Journey',
      destination: 'Tokyo, Japan',
      user_id: 'user-1',
      description: null,
      cover_image: null,
      start_date: null,
      end_date: null,
      created_at: '2024-01-02T00:00:00Z',
      updated_at: '2024-01-02T00:00:00Z',
      deleted_at: null,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseTrips.mockReturnValue({
      trips: mockTrips,
      loading: false,
      error: null,
    });
  });

  it('does not render when not visible', () => {
    const { queryByText } = render(
      <TripPickerModal {...defaultProps} visible={false} />
    );

    expect(queryByText('Add to Trip')).toBeNull();
  });

  it('renders "Add to Trip" header when visible', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('Add to Trip')).toBeTruthy();
  });

  it('shows loading state', () => {
    mockUseTrips.mockReturnValue({
      trips: [],
      loading: true,
      error: null,
    });

    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('Loading trips...')).toBeTruthy();
  });

  it('shows empty state when no trips', () => {
    mockUseTrips.mockReturnValue({
      trips: [],
      loading: false,
      error: null,
    });

    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('No trips yet')).toBeTruthy();
    expect(getByText('Create your first trip to get started')).toBeTruthy();
  });

  it('renders trip list with section label', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('Select a trip')).toBeTruthy();
    expect(getByText('Paris Adventure')).toBeTruthy();
    expect(getByText('Paris, France')).toBeTruthy();
    expect(getByText('Tokyo Journey')).toBeTruthy();
    expect(getByText('Tokyo, Japan')).toBeTruthy();
  });

  it('selects trip on press but does not call onSelect', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    fireEvent.press(getByText('Paris Adventure'));

    // Should NOT call onSelect yet (two-step selection)
    expect(mockOnSelect).not.toHaveBeenCalled();
  });

  it('calls onSelect when Continue is pressed after selecting a trip', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    // Select a trip
    fireEvent.press(getByText('Paris Adventure'));

    // Press Continue
    fireEvent.press(getByText('Continue'));

    expect(mockOnSelect).toHaveBeenCalledWith('trip-1', 'Paris Adventure');
  });

  it('Continue button is disabled when no trip is selected', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    const continueButton = getByText('Continue');
    fireEvent.press(continueButton);

    expect(mockOnSelect).not.toHaveBeenCalled();
  });

  it('calls onCreateNew when "Create New Trip" is pressed', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    fireEvent.press(getByText('Create New Trip'));

    expect(mockOnCreateNew).toHaveBeenCalled();
  });

  it('calls onClose when X is pressed', () => {
    const { UNSAFE_getByType } = render(
      <TripPickerModal {...defaultProps} />
    );

    const touchables = UNSAFE_getByType(require('react-native').Modal)
      .findAllByType(require('react-native').TouchableOpacity);

    const closeButton = touchables.find(
      (node: any) => node.props.hitSlop?.top === 10
    );

    if (closeButton) {
      fireEvent.press(closeButton);
      expect(mockOnClose).toHaveBeenCalled();
    } else {
      const overlay = touchables[0];
      fireEvent.press(overlay);
      expect(mockOnClose).toHaveBeenCalled();
    }
  });

  it('renders trip without destination', () => {
    const tripWithoutDestination: Trip = {
      id: 'trip-3',
      name: 'Weekend Trip',
      destination: null,
      user_id: 'user-1',
      description: null,
      cover_image: null,
      start_date: null,
      end_date: null,
      created_at: '2024-01-03T00:00:00Z',
      updated_at: '2024-01-03T00:00:00Z',
      deleted_at: null,
    };

    mockUseTrips.mockReturnValue({
      trips: [tripWithoutDestination],
      loading: false,
      error: null,
    });

    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('Weekend Trip')).toBeTruthy();
  });

  it('renders Create New Trip button in all states', () => {
    const { getByText, rerender } = render(<TripPickerModal {...defaultProps} />);
    expect(getByText('Create New Trip')).toBeTruthy();

    mockUseTrips.mockReturnValue({
      trips: [],
      loading: false,
      error: null,
    });
    rerender(<TripPickerModal {...defaultProps} />);
    expect(getByText('Create New Trip')).toBeTruthy();

    mockUseTrips.mockReturnValue({
      trips: [],
      loading: true,
      error: null,
    });
    rerender(<TripPickerModal {...defaultProps} />);
    expect(getByText('Create New Trip')).toBeTruthy();
  });
});
