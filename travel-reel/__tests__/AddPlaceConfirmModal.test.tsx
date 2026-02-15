import './setup';
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { AddPlaceConfirmModal } from '../components/features/AddPlaceConfirmModal';
import { DetourSuggestion } from '../hooks/useDetourSuggestions';
import { TripPlace } from '../types/api.types';

function makeSuggestion(overrides?: Partial<{
  name: string;
  afterName: string;
  beforeName: string | undefined;
  dayNumber: number;
  detourKm: number;
  city: string;
  country: string;
}>): DetourSuggestion {
  const place: TripPlace = {
    id: 'place-1',
    tripId: 'trip-1',
    locationId: 'loc-1',
    category: 'gastronomy',
    creatorTip: null,
    source: 'reel_extraction',
    reelId: null,
    createdAt: '2024-01-01',
    location: {
      name: overrides?.name ?? 'Cafe de Flore',
      lat: 48.854,
      lng: 2.332,
      placeId: 'gplace-1',
      category: 'gastronomy',
      city: overrides?.city ?? 'Paris',
      country: overrides?.country ?? 'France',
      photoUrl: null,
      rating: null,
      priceLevel: null,
    },
  };
  return {
    place,
    detourKm: overrides?.detourKm ?? 0.3,
    insertAfterStopIndex: 0,
    bestDayId: 'day-1',
    bestDayNumber: overrides?.dayNumber ?? 1,
    insertAfterStopName: overrides?.afterName ?? 'Eiffel Tower',
    insertBeforeStopName: overrides && 'beforeName' in overrides ? overrides.beforeName : 'Louvre Museum',
  };
}

describe('AddPlaceConfirmModal', () => {
  it('renders nothing when suggestion is null', () => {
    const { toJSON } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={null}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(toJSON()).toBeNull();
  });

  it('renders nothing when not visible', () => {
    const { toJSON } = render(
      <AddPlaceConfirmModal
        visible={false}
        suggestion={makeSuggestion()}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(toJSON()).toBeNull();
  });

  it('shows place name and city when visible', () => {
    const { getAllByText, getByText } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion({ name: 'Cafe de Flore', city: 'Paris', country: 'France' })}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    // Place name appears in both the info section and the insertion context
    expect(getAllByText('Cafe de Flore').length).toBeGreaterThanOrEqual(1);
    expect(getByText('Paris, France')).toBeTruthy();
  });

  it('shows header title "Add to itinerary"', () => {
    const { getByText } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion()}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(getByText('Add to itinerary')).toBeTruthy();
  });

  it('shows insertion context with after and before stop names', () => {
    const { getByText } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion({ afterName: 'Eiffel Tower', beforeName: 'Louvre Museum' })}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
  });

  it('shows day number badge for multi-day', () => {
    const { getByText } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion({ dayNumber: 2 })}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(getByText('Day 2')).toBeTruthy();
  });

  it('shows detour distance', () => {
    const { getByText } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion({ detourKm: 0.5 })}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(getByText('+0.5km detour')).toBeTruthy();
  });

  it('calls onConfirm when Add Stop pressed', () => {
    const onConfirm = jest.fn();
    const { getByTestId } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion()}
        onConfirm={onConfirm}
        onCancel={jest.fn()}
      />
    );
    fireEvent.press(getByTestId('confirm-add-place'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when Cancel pressed', () => {
    const onCancel = jest.fn();
    const { getByTestId } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion()}
        onConfirm={jest.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.press(getByTestId('cancel-add-place'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows loading indicator when loading', () => {
    const { getByTestId, queryByText } = render(
      <AddPlaceConfirmModal
        visible={true}
        suggestion={makeSuggestion()}
        loading={true}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(getByTestId('add-place-loading')).toBeTruthy();
    expect(queryByText('Add Stop')).toBeNull();
  });
});
