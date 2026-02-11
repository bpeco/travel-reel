import './setup';
import React from 'react';
import { render } from '@testing-library/react-native';
import { ItineraryMapView } from '../components/features/ItineraryMapView';
import { ItineraryStop } from '../types/api.types';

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
      category: 'iconico',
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
      category: 'cultura',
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
      category: 'gastronomia',
      city: 'Paris',
      country: 'France',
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
});
