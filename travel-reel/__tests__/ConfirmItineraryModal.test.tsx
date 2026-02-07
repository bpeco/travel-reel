import './setup';
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ConfirmItineraryModal } from '../components/features/ConfirmItineraryModal';

describe('ConfirmItineraryModal', () => {
  const mockOnConfirm = jest.fn();
  const mockOnSkip = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders header with title and subtitle', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByText('Itinerary ready!')).toBeTruthy();
    expect(getByText('Customize it or skip for now')).toBeTruthy();
  });

  it('renders name input and buttons', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByText('Itinerary name')).toBeTruthy();
    expect(getByText('Planned date')).toBeTruthy();
    expect(getByText('Skip for now')).toBeTruthy();
    expect(getByText('Confirm Itinerary')).toBeTruthy();
  });

  it('shows dayNumber as placeholder instead of pre-filling name', () => {
    const { getByPlaceholderText, getByDisplayValue } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        defaultName="My Rome Trip"
        dayNumber={3}
      />
    );

    expect(getByPlaceholderText('Day 3')).toBeTruthy();
    expect(getByDisplayValue('')).toBeTruthy();
  });

  it('calls onConfirm with placeholder name when input is empty', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        dayNumber={2}
      />
    );

    fireEvent.press(getByText('Confirm Itinerary'));

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    const [name, date] = mockOnConfirm.mock.calls[0];
    expect(name).toBe('Day 2');
    expect(date).toBeInstanceOf(Date);
  });

  it('calls onConfirm with "Day 1" placeholder when name is empty', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    fireEvent.press(getByText('Confirm Itinerary'));

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    const [name] = mockOnConfirm.mock.calls[0];
    expect(name).toBe('Day 1');
  });

  it('calls onSkip when Skip button pressed', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    fireEvent.press(getByText('Skip for now'));
    expect(mockOnSkip).toHaveBeenCalledTimes(1);
  });

  it('updates name when user types and confirms with new name', () => {
    const { getByPlaceholderText, getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    const input = getByPlaceholderText('Day 1');
    fireEvent.changeText(input, 'Updated Name');

    fireEvent.press(getByText('Confirm Itinerary'));

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    const [name] = mockOnConfirm.mock.calls[0];
    expect(name).toBe('Updated Name');
  });
});
