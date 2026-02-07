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

  it('calls onConfirm when Confirm button is pressed', () => {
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
    expect(mockOnConfirm).toHaveBeenCalledWith(expect.any(Date));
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
});
