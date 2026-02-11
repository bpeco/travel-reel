import React from 'react';
import { render } from '@testing-library/react-native';
import { ItineraryMapView } from '../components/features/ItineraryMapView';
import { ItineraryStop } from '../types/api.types';

// Mock dependencies
jest.mock('../components/features/MapViewContainer', () => ({
  MapViewContainer: ({ children }: any) => children,
}));

jest.mock('../components/features/CustomMapMarker', () => ({
  CustomMapMarker: () => null,
}));

jest.mock('react-native-maps', () => ({
  Marker: () => null,
  Callout: () => null,
  Polyline: () => null,
}));

describe('ItineraryMapView - Category Filter', () => {
  const mockStops: ItineraryStop[] = [
    {
      id: '1',
      itineraryId: 'itin-1',
      orderIndex: 0,
      location: {
        id: 'loc-1',
        name: 'Louvre Museum',
        category: 'cultura',
        lat: 48.8606,
        lng: 2.3376,
        city: 'Paris',
        country: 'France',
        googlePlaceId: 'place-1',
      },
      createdAt: '2024-01-01T00:00:00Z',
    },
    {
      id: '2',
      itineraryId: 'itin-1',
      orderIndex: 1,
      location: {
        id: 'loc-2',
        name: 'Le Comptoir du Relais',
        category: 'gastronomia',
        lat: 48.8534,
        lng: 2.3368,
        city: 'Paris',
        country: 'France',
        googlePlaceId: 'place-2',
      },
      createdAt: '2024-01-01T00:00:00Z',
    },
    {
      id: '3',
      itineraryId: 'itin-1',
      orderIndex: 2,
      location: {
        id: 'loc-3',
        name: 'Eiffel Tower',
        category: 'iconico',
        lat: 48.8584,
        lng: 2.2945,
        city: 'Paris',
        country: 'France',
        googlePlaceId: 'place-3',
      },
      createdAt: '2024-01-01T00:00:00Z',
    },
  ];

  it('should render category legend when there are multiple categories (single-day)', () => {
    const { getByText } = render(
      <ItineraryMapView stops={mockStops} />
    );

    // Should show category labels in legend
    expect(getByText('Culture')).toBeTruthy();
    expect(getByText('Food')).toBeTruthy();
    expect(getByText('Iconic')).toBeTruthy();
  });

  it('should not render category legend when there is only one category', () => {
    const singleCategoryStops = [mockStops[0]];
    const { queryByText } = render(
      <ItineraryMapView stops={singleCategoryStops} />
    );

    // Should NOT show legend (only 1 category)
    expect(queryByText('Culture')).toBeNull();
  });

  it('should not render category legend in multi-day mode', () => {
    const dayGroups = [
      {
        dayNumber: 1,
        label: 'Day 1',
        color: '#E85D3F',
        stops: mockStops,
        visible: true,
      },
    ];

    const { queryByText } = render(
      <ItineraryMapView
        stops={mockStops}
        dayGroups={dayGroups}
        onToggleDayVisibility={() => {}}
      />
    );

    // Should show day legend
    expect(queryByText('Day 1')).toBeTruthy();
    // Should NOT show category legend
    expect(queryByText('Culture')).toBeNull();
    expect(queryByText('Food')).toBeNull();
  });
});
