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
  plannedDate: '2026-03-15',
  categories: ['cultura', 'gastronomia', 'naturaleza'],
};

describe('ItineraryCard', () => {
  const mockOnPress = jest.fn();
  const mockOnEditDate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders itinerary name', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(getByText('Barcelona Day Trip')).toBeTruthy();
  });

  it('renders formatted planned date when set', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    // Date format: "Sun, Mar 15"
    expect(getByText(/Mar/)).toBeTruthy();
    expect(getByText(/15/)).toBeTruthy();
  });

  it('renders "Not scheduled yet" when no planned date', () => {
    const noPlanDate: ItinerarySummary = {
      ...mockItinerary,
      plannedDate: null,
    };

    const { getByText } = render(
      <ItineraryCard
        itinerary={noPlanDate}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(getByText('Not scheduled yet')).toBeTruthy();
  });

  it('renders category badges for valid categories', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(getByText('Cultura')).toBeTruthy();
    expect(getByText('Gastronomía')).toBeTruthy();
    expect(getByText('Naturaleza')).toBeTruthy();
  });

  it('filters out invalid categories', () => {
    const withInvalid: ItinerarySummary = {
      ...mockItinerary,
      categories: ['cultura', 'invalid-category', 'gastronomia'],
    };

    const { getByText, queryByText } = render(
      <ItineraryCard
        itinerary={withInvalid}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(getByText('Cultura')).toBeTruthy();
    expect(getByText('Gastronomía')).toBeTruthy();
    expect(queryByText('invalid-category')).toBeNull();
  });

  it('deduplicates categories', () => {
    const withDupes: ItinerarySummary = {
      ...mockItinerary,
      categories: ['cultura', 'cultura', 'gastronomia'],
    };

    const { getAllByText, getByText } = render(
      <ItineraryCard
        itinerary={withDupes}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(getAllByText('Cultura')).toHaveLength(1);
    expect(getByText('Gastronomía')).toBeTruthy();
  });

  it('does not render category section when no valid categories', () => {
    const noCategories: ItinerarySummary = {
      ...mockItinerary,
      categories: [],
    };

    const { queryByText } = render(
      <ItineraryCard
        itinerary={noCategories}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(queryByText('Cultura')).toBeNull();
    expect(queryByText('Gastronomía')).toBeNull();
  });

  it('calls onPress when card is tapped', () => {
    const { getByText } = render(
      <ItineraryCard
        itinerary={mockItinerary}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    fireEvent.press(getByText('Barcelona Day Trip'));
    expect(mockOnPress).toHaveBeenCalledTimes(1);
  });

  it('renders with all five category types', () => {
    const allCategories: ItinerarySummary = {
      ...mockItinerary,
      categories: ['cultura', 'gastronomia', 'naturaleza', 'iconico', 'compras'],
    };

    const { getByText } = render(
      <ItineraryCard
        itinerary={allCategories}
        index={0}
        onPress={mockOnPress}
        onEditDate={mockOnEditDate}
      />
    );

    expect(getByText('Cultura')).toBeTruthy();
    expect(getByText('Gastronomía')).toBeTruthy();
    expect(getByText('Naturaleza')).toBeTruthy();
    expect(getByText('Icónico')).toBeTruthy();
    expect(getByText('Compras')).toBeTruthy();
  });
});
