import './setup';
import React from 'react';
import { render } from '@testing-library/react-native';
import { CustomMapMarker } from '../components/features/CustomMapMarker';

describe('CustomMapMarker', () => {
  it('renders the correct order number (1-based)', () => {
    const { getByText } = render(
      <CustomMapMarker orderIndex={0} category="iconico" />
    );
    expect(getByText('1')).toBeTruthy();
  });

  it('renders higher order numbers', () => {
    const { getByText } = render(
      <CustomMapMarker orderIndex={4} category="cultura" />
    );
    expect(getByText('5')).toBeTruthy();
  });

  it('accepts a color override prop', () => {
    const { getByText } = render(
      <CustomMapMarker orderIndex={0} category="iconico" color="#FF0000" />
    );
    expect(getByText('1')).toBeTruthy();
  });

  it('renders with isSelected prop', () => {
    const { getByText } = render(
      <CustomMapMarker orderIndex={2} category="gastronomia" isSelected />
    );
    expect(getByText('3')).toBeTruthy();
  });

  it('renders for all category types', () => {
    const categories = ['cultura', 'gastronomia', 'naturaleza', 'iconico', 'compras'];
    categories.forEach((cat, index) => {
      const { getByText } = render(
        <CustomMapMarker orderIndex={index} category={cat} />
      );
      expect(getByText(String(index + 1))).toBeTruthy();
    });
  });
});
