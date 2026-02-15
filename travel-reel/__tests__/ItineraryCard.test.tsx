import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ItineraryCard } from '../components/features/ItineraryCard';
import { ItinerarySummary } from '../types/api.types';

const mockItinerary: ItinerarySummary = {
  id: 'itin-1',
  name: 'Barcelona Day Trip',
  status: 'draft',
  createdAt: '2026-01-15T10:00:00Z',
  reelId: 'reel-1',
  dayCount: 1,
  categories: ['activities', 'gastronomy', 'nature'],
  stopCount: 5,
};

describe('ItineraryCard', () => {
  const mockOnPress = jest.fn();
  const mockOnEdit = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders itinerary name', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    expect(getByText('Barcelona Day Trip')).toBeTruthy();
  });

  it('renders day count', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    expect(getByText('1 day')).toBeTruthy();
  });

  it('renders plural days when dayCount > 1', () => {
    const multiDay: ItinerarySummary = {
      ...mockItinerary,
      dayCount: 3,
    };

    const { getByText } = render(
      <ItineraryCard
        itinerary={multiDay}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    expect(getByText('3 days')).toBeTruthy();
  });

  it('renders category badge icons for valid categories', () => {
    const { UNSAFE_getAllByType } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    // CategoryBadge now renders icons, not text - verify badges are present via component count
    const { CategoryBadge } = require('../components/features/CategoryBadge');
    const badges = UNSAFE_getAllByType(CategoryBadge);
    expect(badges).toHaveLength(3);
  });

  it('filters out invalid categories', () => {
    const withInvalid: ItinerarySummary = {
      ...mockItinerary,
      categories: ['activities', 'invalid-category', 'gastronomy'],
    };

    const { UNSAFE_getAllByType } = render(
      <ItineraryCard
        itinerary={withInvalid}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    const { CategoryBadge } = require('../components/features/CategoryBadge');
    const badges = UNSAFE_getAllByType(CategoryBadge);
    expect(badges).toHaveLength(2);
  });

  it('deduplicates categories', () => {
    const withDupes: ItinerarySummary = {
      ...mockItinerary,
      categories: ['activities', 'activities', 'gastronomy'],
    };

    const { UNSAFE_getAllByType } = render(
      <ItineraryCard
        itinerary={withDupes}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    const { CategoryBadge } = require('../components/features/CategoryBadge');
    const badges = UNSAFE_getAllByType(CategoryBadge);
    expect(badges).toHaveLength(2);
  });

  it('does not render category section when no valid categories', () => {
    const noCategories: ItinerarySummary = {
      ...mockItinerary,
      categories: [],
    };

    const { UNSAFE_queryAllByType } = render(
      <ItineraryCard
        itinerary={noCategories}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    const { CategoryBadge } = require('../components/features/CategoryBadge');
    const badges = UNSAFE_queryAllByType(CategoryBadge);
    expect(badges).toHaveLength(0);
  });

  it('calls onPress when card is tapped', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    fireEvent.press(getByText('Barcelona Day Trip'));
    expect(mockOnPress).toHaveBeenCalledTimes(1);
  });

  it('renders with all five category types', () => {
    const allCategories: ItinerarySummary = {
      ...mockItinerary,
      categories: ['activities', 'gastronomy', 'nature', 'nightlife', 'shopping'],
    };

    const { UNSAFE_getAllByType } = render(
      <ItineraryCard
        itinerary={allCategories}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    const { CategoryBadge } = require('../components/features/CategoryBadge');
    const badges = UNSAFE_getAllByType(CategoryBadge);
    expect(badges).toHaveLength(5);
  });

  it('renders stop count badge', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    expect(getByText('5 stops')).toBeTruthy();
  });

  it('renders singular "stop" for single stop', () => {
    const singleStop: ItinerarySummary = {
      ...mockItinerary,
      stopCount: 1,
    };

    const { getByText } = render(
      <ItineraryCard
        itinerary={singleStop}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    expect(getByText('1 stop')).toBeTruthy();
  });

  it('does not render stop count badge when stopCount is 0', () => {
    const noStops: ItinerarySummary = {
      ...mockItinerary,
      stopCount: 0,
    };

    const { queryByText } = render(
      <ItineraryCard
        itinerary={noStops}
        index={0}
        onPress={mockOnPress}
        onEdit={mockOnEdit}
      />
    );

    expect(queryByText(/stop/)).toBeNull();
  });
});
