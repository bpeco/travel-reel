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
    expect(getByText('Skip for now')).toBeTruthy();
    expect(getByText('Confirm Itinerary')).toBeTruthy();
  });

  it('shows defaultName as placeholder', () => {
    const { getByPlaceholderText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        defaultName="My Rome Trip"
      />
    );

    expect(getByPlaceholderText('My Rome Trip')).toBeTruthy();
  });

  it('uses "My Itinerary" as default placeholder when no defaultName', () => {
    const { getByPlaceholderText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByPlaceholderText('My Itinerary')).toBeTruthy();
  });

  it('calls onConfirm with placeholder name when input is empty', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        defaultName="Paris Trip"
      />
    );

    fireEvent.press(getByText('Confirm Itinerary'));

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    expect(mockOnConfirm).toHaveBeenCalledWith('Paris Trip');
  });

  it('calls onConfirm with "My Itinerary" when no defaultName and input is empty', () => {
    const { getByText } = render(
      <ConfirmItineraryModal
        visible={true}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    fireEvent.press(getByText('Confirm Itinerary'));

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    expect(mockOnConfirm).toHaveBeenCalledWith('My Itinerary');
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

    const input = getByPlaceholderText('My Itinerary');
    fireEvent.changeText(input, 'Updated Name');

    fireEvent.press(getByText('Confirm Itinerary'));

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    expect(mockOnConfirm).toHaveBeenCalledWith('Updated Name');
  });
});
