import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { DatePickerModal } from '../components/features/DatePickerModal';

describe('DatePickerModal', () => {
  const mockOnConfirm = jest.fn();
  const mockOnSkip = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders when visible', () => {
    const { getByText } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByText('Set Date')).toBeTruthy();
    expect(getByText('When do you want to explore?')).toBeTruthy();
  });

  it('renders Skip and Confirm buttons', () => {
    const { getByText } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByText('Skip')).toBeTruthy();
    expect(getByText('Confirm')).toBeTruthy();
  });

  it('calls onSkip when Skip button is pressed', () => {
    const { getByText } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    fireEvent.press(getByText('Skip'));
    expect(mockOnSkip).toHaveBeenCalledTimes(1);
  });

  it('calls onConfirm with { date } when Confirm button is pressed', () => {
    const { getByText } = render(
      <DatePickerModal
        visible={true}
        currentDate={new Date('2026-03-15')}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    fireEvent.press(getByText('Confirm'));
    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
    expect(mockOnConfirm).toHaveBeenCalledWith({
      date: expect.any(Date),
      name: undefined,
    });
  });

  it('renders the date picker component', () => {
    const { getByTestId } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByTestId('date-picker')).toBeTruthy();
  });

  it('does not render content when not visible', () => {
    const { queryByText } = render(
      <DatePickerModal
        visible={false}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(queryByText('Set Date')).toBeNull();
  });

  it('renders with a provided current date', () => {
    const { getByText } = render(
      <DatePickerModal
        visible={true}
        currentDate={new Date('2026-06-20')}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
      />
    );

    expect(getByText('Set Date')).toBeTruthy();
    expect(getByText('Confirm')).toBeTruthy();
  });

  it('renders edit-itinerary mode with name input', () => {
    const { getByText, getByPlaceholderText } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        mode="edit-itinerary"
        currentName="Day 1 Itinerary"
      />
    );

    expect(getByText('Edit Itinerary')).toBeTruthy();
    expect(getByText('Update name and planned date')).toBeTruthy();
    expect(getByPlaceholderText('Day 1')).toBeTruthy();
  });

  it('includes name in onConfirm result for edit-itinerary mode', () => {
    const { getByText, getByPlaceholderText } = render(
      <DatePickerModal
        visible={true}
        currentDate={new Date('2026-03-15')}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        mode="edit-itinerary"
        currentName="Original Name"
      />
    );

    // Change name
    fireEvent.changeText(getByPlaceholderText('Day 1'), 'Updated Name');

    fireEvent.press(getByText('Confirm'));
    expect(mockOnConfirm).toHaveBeenCalledWith({
      date: expect.any(Date),
      name: 'Updated Name',
    });
  });

  it('does not show name input in date-only mode', () => {
    const { queryByPlaceholderText } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        mode="date-only"
      />
    );

    expect(queryByPlaceholderText('Day 1')).toBeNull();
  });

  it('uses custom title and subtitle over defaults', () => {
    const { getByText } = render(
      <DatePickerModal
        visible={true}
        currentDate={null}
        onConfirm={mockOnConfirm}
        onSkip={mockOnSkip}
        mode="edit-itinerary"
        title="Custom Title"
        subtitle="Custom subtitle"
      />
    );

    expect(getByText('Custom Title')).toBeTruthy();
    expect(getByText('Custom subtitle')).toBeTruthy();
  });
});
