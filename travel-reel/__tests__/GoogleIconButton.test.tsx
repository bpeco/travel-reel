import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { GoogleIconButton } from '../components/common/GoogleIconButton';

describe('GoogleIconButton', () => {
  it('renders with correct testID', () => {
    const { getByTestId } = render(
      <GoogleIconButton onPress={jest.fn()} />
    );
    expect(getByTestId('google-icon-button')).toBeTruthy();
  });

  it('calls onPress when pressed', () => {
    const onPress = jest.fn();
    const { getByTestId } = render(
      <GoogleIconButton onPress={onPress} />
    );
    fireEvent.press(getByTestId('google-icon-button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not call onPress when disabled', () => {
    const onPress = jest.fn();
    const { getByTestId } = render(
      <GoogleIconButton onPress={onPress} disabled />
    );
    fireEvent.press(getByTestId('google-icon-button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('has correct accessibility label', () => {
    const { getByLabelText } = render(
      <GoogleIconButton onPress={jest.fn()} />
    );
    expect(getByLabelText('Continue with Google')).toBeTruthy();
  });

  it('has button accessibility role', () => {
    const { getByRole } = render(
      <GoogleIconButton onPress={jest.fn()} />
    );
    expect(getByRole('button')).toBeTruthy();
  });
});
