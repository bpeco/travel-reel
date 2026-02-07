import './setup';
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { FloatingActionBar } from '../components/features/FloatingActionBar';

describe('FloatingActionBar', () => {
  const mockOnMapsPress = jest.fn();
  const mockOnScoutPress = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders Maps and Scout buttons', () => {
    const { getByText } = render(
      <FloatingActionBar
        onMapsPress={mockOnMapsPress}
        onScoutPress={mockOnScoutPress}
      />
    );

    expect(getByText('Maps')).toBeTruthy();
    expect(getByText('Scout AI')).toBeTruthy();
  });

  it('calls onMapsPress when Maps button is pressed', () => {
    const { getByText } = render(
      <FloatingActionBar
        onMapsPress={mockOnMapsPress}
        onScoutPress={mockOnScoutPress}
      />
    );

    fireEvent.press(getByText('Maps'));
    expect(mockOnMapsPress).toHaveBeenCalledTimes(1);
  });

  it('calls onScoutPress when Scout button is pressed', () => {
    const { getByText } = render(
      <FloatingActionBar
        onMapsPress={mockOnMapsPress}
        onScoutPress={mockOnScoutPress}
      />
    );

    fireEvent.press(getByText('Scout AI'));
    expect(mockOnScoutPress).toHaveBeenCalledTimes(1);
  });

  it('does not call onMapsPress when disabled', () => {
    const { getByText } = render(
      <FloatingActionBar
        onMapsPress={mockOnMapsPress}
        onScoutPress={mockOnScoutPress}
        disabled
      />
    );

    fireEvent.press(getByText('Maps'));
    expect(mockOnMapsPress).not.toHaveBeenCalled();
  });

  it('still calls onScoutPress when disabled (only Maps is disabled)', () => {
    const { getByText } = render(
      <FloatingActionBar
        onMapsPress={mockOnMapsPress}
        onScoutPress={mockOnScoutPress}
        disabled
      />
    );

    fireEvent.press(getByText('Scout AI'));
    expect(mockOnScoutPress).toHaveBeenCalledTimes(1);
  });
});
