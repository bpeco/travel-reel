import React from 'react';
import { render } from '@testing-library/react-native';
import { BoardingPassCard } from '../components/features/BoardingPassCard';

jest.mock('../services/supabase', () => ({
  supabase: {
    auth: { onAuthStateChange: jest.fn().mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } }) },
    from: jest.fn(),
  },
}));

describe('BoardingPassCard', () => {
  const defaultProps = {
    firstName: 'Bauti',
    tripsCount: 3,
    itinerariesCount: 5,
    reelsCount: 7,
    nextTripName: 'Tokyo Trip',
  };

  it('renders "BOARDING PASS" text', () => {
    const { getByText } = render(<BoardingPassCard {...defaultProps} />);
    expect(getByText('BOARDING PASS')).toBeTruthy();
  });

  it('displays user first name in uppercase', () => {
    const { getByText } = render(<BoardingPassCard {...defaultProps} />);
    expect(getByText('BAUTI')).toBeTruthy();
  });

  it('shows correct trip count', () => {
    const { getByText } = render(<BoardingPassCard {...defaultProps} />);
    expect(getByText('3')).toBeTruthy();
    expect(getByText('Trips')).toBeTruthy();
  });

  it('shows correct itinerary count', () => {
    const { getByText } = render(<BoardingPassCard {...defaultProps} />);
    expect(getByText('5')).toBeTruthy();
    expect(getByText('Itineraries')).toBeTruthy();
  });

  it('shows correct reels count', () => {
    const { getByText } = render(<BoardingPassCard {...defaultProps} />);
    expect(getByText('7')).toBeTruthy();
    expect(getByText('REELS ADDED')).toBeTruthy();
  });

  it('shows next trip name when provided', () => {
    const { getByText } = render(<BoardingPassCard {...defaultProps} />);
    expect(getByText('Tokyo Trip')).toBeTruthy();
    expect(getByText('NEXT TRIP')).toBeTruthy();
  });

  it('shows "Plan one!" fallback when no next trip', () => {
    const { getByText } = render(
      <BoardingPassCard {...defaultProps} nextTripName={null} />
    );
    expect(getByText('Plan one!')).toBeTruthy();
  });

  it('shows zero values gracefully (empty state)', () => {
    const { getByText, getAllByText } = render(
      <BoardingPassCard
        firstName="New User"
        tripsCount={0}
        itinerariesCount={0}
        reelsCount={0}
        nextTripName={null}
      />
    );
    // All three stat values are 0
    const zeros = getAllByText('0');
    expect(zeros.length).toBe(3);
    expect(getByText('Plan one!')).toBeTruthy();
    expect(getByText('NEW USER')).toBeTruthy();
  });
});
