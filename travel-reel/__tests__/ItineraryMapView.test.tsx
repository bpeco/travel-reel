import './setup';
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ItineraryMapView } from '../components/features/ItineraryMapView';
import { ItineraryStop, TripPlace } from '../types/api.types';

const mockStops: ItineraryStop[] = [
  {
    id: 'stop-1',
    orderIndex: 0,
    distanceToNextKm: 2.5,
    userNotes: null,
    location: {
      id: 'loc-1',
      name: 'Eiffel Tower',
      lat: 48.8584,
      lng: 2.2945,
      placeId: 'ChIJ1',
      category: 'activities',
      city: 'Paris',
      country: 'France',
    },
  },
  {
    id: 'stop-2',
    orderIndex: 1,
    distanceToNextKm: 1.2,
    userNotes: null,
    location: {
      id: 'loc-2',
      name: 'Louvre Museum',
      lat: 48.8606,
      lng: 2.3376,
      placeId: 'ChIJ2',
      category: 'activities',
      city: 'Paris',
      country: 'France',
    },
  },
  {
    id: 'stop-3',
    orderIndex: 2,
    distanceToNextKm: null,
    userNotes: null,
    location: {
      id: 'loc-3',
      name: 'Cafe de Flore',
      lat: 48.854,
      lng: 2.3326,
      placeId: 'ChIJ3',
      category: 'gastronomy',
      city: 'Paris',
      country: 'France',
    },
  },
];

const mockTripPlaces: TripPlace[] = [
  {
    id: 'tp-1',
    tripId: 'trip-1',
    locationId: 'loc-place-1',
    category: 'gastronomy',
    creatorTip: null,
    source: 'reel_extraction',
    reelId: null,
    createdAt: '2024-01-01',
    location: {
      name: 'Le Petit Cler',
      lat: 48.857,
      lng: 2.310,
      placeId: 'gp-1',
      category: 'gastronomy',
      city: 'Paris',
      country: 'France',
      photoUrl: null,
      rating: 4.5,
      priceLevel: 2,
    },
  },
  {
    id: 'tp-2',
    tripId: 'trip-1',
    locationId: 'loc-place-2',
    category: 'nature',
    creatorTip: null,
    source: 'reel_extraction',
    reelId: null,
    createdAt: '2024-01-01',
    location: {
      name: 'Jardin du Luxembourg',
      lat: 48.846,
      lng: 2.337,
      placeId: 'gp-2',
      category: 'nature',
      city: 'Paris',
      country: 'France',
      photoUrl: null,
      rating: 4.8,
      priceLevel: 0,
    },
  },
];

describe('ItineraryMapView', () => {
  it('renders markers for each stop', () => {
    const { getAllByTestId } = render(
      <ItineraryMapView stops={mockStops} />
    );
    const markers = getAllByTestId('map-marker');
    expect(markers).toHaveLength(3);
  });

  it('renders a polyline when multiple stops exist', () => {
    const { getAllByTestId } = render(
      <ItineraryMapView stops={mockStops} />
    );
    const polylines = getAllByTestId('map-polyline');
    expect(polylines).toHaveLength(1);
  });

  it('does not render polyline for a single stop', () => {
    const { queryAllByTestId } = render(
      <ItineraryMapView stops={[mockStops[0]]} />
    );
    const polylines = queryAllByTestId('map-polyline');
    expect(polylines).toHaveLength(0);
  });

  it('renders empty state when no stops', () => {
    const { getByText } = render(
      <ItineraryMapView stops={[]} />
    );
    expect(getByText('No stops to display')).toBeTruthy();
  });

  it('renders callouts with stop names', () => {
    const { getByText } = render(
      <ItineraryMapView stops={mockStops} />
    );
    expect(getByText('Eiffel Tower')).toBeTruthy();
    expect(getByText('Louvre Museum')).toBeTruthy();
    expect(getByText('Cafe de Flore')).toBeTruthy();
  });

  // Trip places overlay tests
  it('renders place markers when tripPlaces provided', () => {
    const { getAllByTestId } = render(
      <ItineraryMapView stops={mockStops} tripPlaces={mockTripPlaces} />
    );
    const placeMarkers = getAllByTestId('place-marker');
    expect(placeMarkers).toHaveLength(2);
  });

  it('does not render place markers when no tripPlaces', () => {
    const { queryAllByTestId } = render(
      <ItineraryMapView stops={mockStops} />
    );
    const placeMarkers = queryAllByTestId('place-marker');
    expect(placeMarkers).toHaveLength(0);
  });

  it('shows Saved in legend when places exist', () => {
    const { getByText } = render(
      <ItineraryMapView stops={mockStops} tripPlaces={mockTripPlaces} />
    );
    expect(getByText('Saved')).toBeTruthy();
  });

  it('does not show Saved in legend when no places', () => {
    const { queryByText } = render(
      <ItineraryMapView stops={mockStops} />
    );
    expect(queryByText('Saved')).toBeNull();
  });

  it('hides place markers when Saved legend toggled off', () => {
    const { getByTestId, queryAllByTestId, getAllByTestId } = render(
      <ItineraryMapView stops={mockStops} tripPlaces={mockTripPlaces} />
    );
    // Initially places visible
    expect(getAllByTestId('place-marker')).toHaveLength(2);
    // Toggle off
    fireEvent.press(getByTestId('saved-legend-toggle'));
    expect(queryAllByTestId('place-marker')).toHaveLength(0);
  });

  it('excludes places that are already stops (by locationId)', () => {
    const overlappingPlace: TripPlace = {
      ...mockTripPlaces[0],
      id: 'tp-overlap',
      locationId: 'loc-1', // Same as stop-1's location.id
    };
    const { queryAllByTestId } = render(
      <ItineraryMapView stops={mockStops} tripPlaces={[overlappingPlace]} />
    );
    const placeMarkers = queryAllByTestId('place-marker');
    expect(placeMarkers).toHaveLength(0);
  });

  it('renders place name and category in callout', () => {
    const { getByText } = render(
      <ItineraryMapView stops={mockStops} tripPlaces={mockTripPlaces} />
    );
    expect(getByText('Le Petit Cler')).toBeTruthy();
    expect(getByText('Jardin du Luxembourg')).toBeTruthy();
  });

  it('shows "Tap to add" when onAddPlaceAsStop provided', () => {
    const { getAllByText } = render(
      <ItineraryMapView
        stops={mockStops}
        tripPlaces={mockTripPlaces}
        onAddPlaceAsStop={jest.fn()}
      />
    );
    expect(getAllByText('Tap to add')).toHaveLength(2);
  });
});
