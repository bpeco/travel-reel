import './setup';
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { DetourSuggestionsCard } from '../components/features/DetourSuggestionsCard';
import { DetourSuggestion } from '../hooks/useDetourSuggestions';
import { TripPlace } from '../types/api.types';

function makeSuggestion(
  id: string,
  detourKm: number,
  overrides?: Partial<{
    name: string;
    afterName: string;
    beforeName: string | undefined;
    dayNumber: number;
  }>
): DetourSuggestion {
  const place: TripPlace = {
    id,
    tripId: 'trip-1',
    locationId: `loc-${id}`,
    category: 'gastronomy',
    creatorTip: null,
    source: 'reel_extraction',
    reelId: null,
    createdAt: '2024-01-01',
    location: {
      name: overrides?.name || `Place ${id}`,
      lat: 48.855,
      lng: 2.340,
      placeId: `gplace-${id}`,
      category: 'gastronomy',
      city: 'Paris',
      country: 'France',
      photoUrl: null,
      rating: null,
      priceLevel: null,
    },
  };
  return {
    place,
    detourKm,
    insertAfterStopIndex: 0,
    bestDayId: 'day-1',
    bestDayNumber: overrides?.dayNumber ?? 1,
    insertAfterStopName: overrides?.afterName ?? 'Eiffel Tower',
    insertBeforeStopName: overrides && 'beforeName' in overrides ? overrides.beforeName : 'Louvre Museum',
  };
}

describe('DetourSuggestionsCard', () => {
  it('renders nothing when suggestions is empty', () => {
    const { toJSON } = render(
      <DetourSuggestionsCard suggestions={[]} onPressSuggestion={jest.fn()} />
    );
    expect(toJSON()).toBeNull();
  });

  it('renders header with correct suggestion count', () => {
    const suggestions = [
      makeSuggestion('p1', 0.3),
      makeSuggestion('p2', 0.7),
    ];
    const { getByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    expect(getByText('2 saved places on your way')).toBeTruthy();
  });

  it('renders singular "place" for single suggestion', () => {
    const suggestions = [makeSuggestion('p1', 0.3)];
    const { getByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    expect(getByText('1 saved place on your way')).toBeTruthy();
  });

  it('does not show suggestion rows when collapsed', () => {
    const suggestions = [makeSuggestion('p1', 0.3, { name: 'Cafe Flore' })];
    const { queryByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    expect(queryByText('Cafe Flore')).toBeNull();
  });

  it('shows suggestion rows after expanding', () => {
    const suggestions = [makeSuggestion('p1', 0.3, { name: 'Cafe Flore' })];
    const { getByTestId, getByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    fireEvent.press(getByTestId('detour-header'));
    expect(getByText('Cafe Flore')).toBeTruthy();
    expect(getByText('+0.3km')).toBeTruthy();
  });

  it('shows "Between X & Y" context text when expanded', () => {
    const suggestions = [
      makeSuggestion('p1', 0.3, { afterName: 'Eiffel Tower', beforeName: 'Louvre Museum' }),
    ];
    const { getByTestId, getByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    fireEvent.press(getByTestId('detour-header'));
    expect(getByText('Between Eiffel Tower & Louvre Museum')).toBeTruthy();
  });

  it('shows "After X" when insertBeforeStopName is undefined', () => {
    const suggestions = [
      makeSuggestion('p1', 0.3, { afterName: 'Eiffel Tower', beforeName: undefined }),
    ];
    const { getByTestId, getByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    fireEvent.press(getByTestId('detour-header'));
    expect(getByText('After Eiffel Tower')).toBeTruthy();
  });

  it('shows day number for multi-day suggestions', () => {
    const suggestions = [
      makeSuggestion('p1', 0.3, { afterName: 'Stop A', beforeName: 'Stop B', dayNumber: 1 }),
      makeSuggestion('p2', 0.5, { afterName: 'Stop C', beforeName: 'Stop D', dayNumber: 2 }),
    ];
    const { getByTestId, getByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    fireEvent.press(getByTestId('detour-header'));
    expect(getByText(/Between Stop A & Stop B · Day 1/)).toBeTruthy();
    expect(getByText(/Between Stop C & Stop D · Day 2/)).toBeTruthy();
  });

  it('collapses on second header press', () => {
    const suggestions = [makeSuggestion('p1', 0.3, { name: 'Cafe Flore' })];
    const { getByTestId, queryByText } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={jest.fn()} />
    );
    fireEvent.press(getByTestId('detour-header'));
    fireEvent.press(getByTestId('detour-header'));
    expect(queryByText('Cafe Flore')).toBeNull();
  });

  it('calls onPressSuggestion when Add button pressed', () => {
    const onPress = jest.fn();
    const suggestions = [makeSuggestion('p1', 0.5, { name: 'Le Marais Bistro' })];
    const { getByTestId } = render(
      <DetourSuggestionsCard suggestions={suggestions} onPressSuggestion={onPress} />
    );
    fireEvent.press(getByTestId('detour-header'));
    fireEvent.press(getByTestId('add-suggestion-p1'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledWith(suggestions[0]);
  });
});
