import React from 'react';
import { Platform } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { AppleIconButton } from '../components/common/AppleIconButton';

describe('AppleIconButton', () => {
  describe('on iOS', () => {
    beforeAll(() => {
      Platform.OS = 'ios';
    });

    it('renders the button on iOS', () => {
      const { getByTestId } = render(
        <AppleIconButton onPress={jest.fn()} />
      );
      expect(getByTestId('apple-icon-button')).toBeTruthy();
    });

    it('calls onPress when pressed on iOS', () => {
      const onPress = jest.fn();
      const { getByTestId } = render(
        <AppleIconButton onPress={onPress} />
      );
      fireEvent.press(getByTestId('apple-icon-button'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('does not call onPress when disabled', () => {
      const onPress = jest.fn();
      const { getByTestId } = render(
        <AppleIconButton onPress={onPress} disabled />
      );
      fireEvent.press(getByTestId('apple-icon-button'));
      expect(onPress).not.toHaveBeenCalled();
    });

    it('has correct accessibility label', () => {
      const { getByLabelText } = render(
        <AppleIconButton onPress={jest.fn()} />
      );
      expect(getByLabelText('Continue with Apple')).toBeTruthy();
    });

    it('has button accessibility role', () => {
      const { getByRole } = render(
        <AppleIconButton onPress={jest.fn()} />
      );
      expect(getByRole('button')).toBeTruthy();
    });
  });

  describe('on Android', () => {
    beforeAll(() => {
      Platform.OS = 'android';
    });

    afterAll(() => {
      Platform.OS = 'ios';
    });

    it('returns null on Android', () => {
      const { toJSON } = render(
        <AppleIconButton onPress={jest.fn()} />
      );
      expect(toJSON()).toBeNull();
    });
  });
});
