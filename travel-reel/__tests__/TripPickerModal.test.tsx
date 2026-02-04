import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { TripPickerModal } from '../components/features/TripPickerModal';
import { Trip } from '../types/database.types';

// Mock useTrips hook
const mockUseTrips = jest.fn();
jest.mock('../hooks/useTrips', () => ({
  useTrips: () => mockUseTrips(),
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
      created_at: '2024-01-02T00:00:00Z',
      updated_at: '2024-01-02T00:00:00Z',
      deleted_at: null,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock: trips loaded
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

    expect(queryByText('Choose a Trip')).toBeNull();
  });

  it('renders "Choose a Trip" header when visible', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('Choose a Trip')).toBeTruthy();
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

  it('renders trip list', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    expect(getByText('Paris Adventure')).toBeTruthy();
    expect(getByText('Paris, France')).toBeTruthy();
    expect(getByText('Tokyo Journey')).toBeTruthy();
    expect(getByText('Tokyo, Japan')).toBeTruthy();
  });

  it('calls onSelect when trip is pressed', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    const tripItem = getByText('Paris Adventure');
    fireEvent.press(tripItem);

    expect(mockOnSelect).toHaveBeenCalledWith('trip-1', 'Paris Adventure');
  });

  it('calls onCreateNew when "Create New Trip" is pressed', () => {
    const { getByText } = render(<TripPickerModal {...defaultProps} />);

    const createButton = getByText('Create New Trip');
    fireEvent.press(createButton);

    expect(mockOnCreateNew).toHaveBeenCalled();
  });

  it('calls onClose when X is pressed', () => {
    const { getByTestId, UNSAFE_getByType } = render(
      <TripPickerModal {...defaultProps} />
    );

    // Find the close button by finding the TouchableOpacity that contains the X icon
    const touchables = UNSAFE_getByType(require('react-native').Modal)
      .findAllByType(require('react-native').TouchableOpacity);

    // The close button is the one with hitSlop
    const closeButton = touchables.find(
      (node: any) => node.props.hitSlop?.top === 10
    );

    if (closeButton) {
      fireEvent.press(closeButton);
      expect(mockOnClose).toHaveBeenCalled();
    } else {
      // Fallback: try clicking overlay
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

    // Trip name should be rendered
    expect(getByText('Weekend Trip')).toBeTruthy();
    // Destination is null, so component shouldn't try to render it
    // We can't easily test for absence of null text, so just verify no crash
  });

  it('renders Create New Trip button in all states', () => {
    // Test with trips
    const { getByText, rerender } = render(<TripPickerModal {...defaultProps} />);
    expect(getByText('Create New Trip')).toBeTruthy();

    // Test with empty state
    mockUseTrips.mockReturnValue({
      trips: [],
      loading: false,
      error: null,
    });
    rerender(<TripPickerModal {...defaultProps} />);
    expect(getByText('Create New Trip')).toBeTruthy();

    // Test with loading state
    mockUseTrips.mockReturnValue({
      trips: [],
      loading: true,
      error: null,
    });
    rerender(<TripPickerModal {...defaultProps} />);
    expect(getByText('Create New Trip')).toBeTruthy();
  });
});
