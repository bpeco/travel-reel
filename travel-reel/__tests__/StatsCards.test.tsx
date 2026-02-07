import React from 'react';
import { render } from '@testing-library/react-native';
import { StatsCards } from '../components/features/StatsCards';

describe('StatsCards', () => {
  it('renders with totalStops and foodStops', () => {
    const { getByText } = render(
      <StatsCards totalStops={10} foodStops={5} />
    );

    expect(getByText('10')).toBeTruthy();
    expect(getByText('Stops')).toBeTruthy();
    expect(getByText('5')).toBeTruthy();
    expect(getByText('Food')).toBeTruthy();
    expect(getByText('?')).toBeTruthy();
    expect(getByText('Coming Soon')).toBeTruthy();
  });

  it('renders with zero values', () => {
    const { getAllByText, getByText } = render(
      <StatsCards totalStops={0} foodStops={0} />
    );

    const zeros = getAllByText('0');
    expect(zeros).toHaveLength(2);
    expect(getByText('Stops')).toBeTruthy();
    expect(getByText('Food')).toBeTruthy();
  });

  it('renders with large values', () => {
    const { getByText } = render(
      <StatsCards totalStops={99} foodStops={50} />
    );

    expect(getByText('99')).toBeTruthy();
    expect(getByText('50')).toBeTruthy();
  });

  it('renders all three cards', () => {
    const { getByText } = render(
      <StatsCards totalStops={10} foodStops={5} />
    );

    // First card
    expect(getByText('10')).toBeTruthy();
    expect(getByText('Stops')).toBeTruthy();

    // Second card
    expect(getByText('5')).toBeTruthy();
    expect(getByText('Food')).toBeTruthy();

    // Third card
    expect(getByText('?')).toBeTruthy();
    expect(getByText('Coming Soon')).toBeTruthy();
  });

  it('renders when foodStops equals totalStops', () => {
    const { getAllByText, getByText } = render(
      <StatsCards totalStops={10} foodStops={10} />
    );

    const tens = getAllByText('10');
    expect(tens).toHaveLength(2);
    expect(getByText('Stops')).toBeTruthy();
    expect(getByText('Food')).toBeTruthy();
  });

  it('renders when foodStops is greater than totalStops (edge case)', () => {
    const { getByText } = render(
      <StatsCards totalStops={5} foodStops={10} />
    );

    expect(getByText('5')).toBeTruthy();
    expect(getByText('10')).toBeTruthy();
  });

  it('renders with single-digit values', () => {
    const { getAllByText, getByText } = render(
      <StatsCards totalStops={1} foodStops={1} />
    );

    const ones = getAllByText('1');
    expect(ones).toHaveLength(2);
    expect(getByText('Stops')).toBeTruthy();
    expect(getByText('Food')).toBeTruthy();
  });
});
