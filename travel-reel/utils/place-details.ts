import { googlePlacesHeaders } from './google-headers';

/**
 * Shared utilities for fetching and parsing Google Places details.
 * Extracted from itinerary/[id].tsx to be reused by SearchLocationModal's confirm flow.
 */

export interface PlaceDetails {
  name: string;
  lat: number;
  lng: number;
  category: string;
  city?: string;
  country?: string;
  placeId: string;
}

export function inferCategory(types: string[] = []): string {
  if (types.some((t) => ['museum', 'art_gallery', 'church', 'temple', 'synagogue', 'mosque'].includes(t))) {
    return 'activities';
  }
  if (types.some((t) => ['restaurant', 'cafe', 'bakery', 'meal_takeaway', 'food'].includes(t))) {
    return 'gastronomy';
  }
  if (types.some((t) => ['bar', 'night_club', 'pub'].includes(t))) {
    return 'nightlife';
  }
  if (types.some((t) => ['park', 'natural_feature', 'beach', 'campground'].includes(t))) {
    return 'nature';
  }
  if (types.some((t) => ['shopping_mall', 'store', 'clothing_store', 'jewelry_store'].includes(t))) {
    return 'shopping';
  }
  return 'activities';
}

export function extractCity(components: any[] = []): string | undefined {
  const cityComponent = components.find((c: any) =>
    c.types.includes('locality') || c.types.includes('administrative_area_level_2')
  );
  return cityComponent?.longText;
}

export function extractCountry(components: any[] = []): string | undefined {
  const countryComponent = components.find((c: any) => c.types.includes('country'));
  return countryComponent?.longText;
}

export async function fetchPlaceDetails(placeId: string): Promise<PlaceDetails> {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    throw new Error('Google Places API key not configured');
  }

  const response = await fetch(
    `https://places.googleapis.com/v1/places/${placeId}?fields=displayName,location,types,addressComponents`,
    {
      headers: {
        ...googlePlacesHeaders(apiKey),
        'X-Goog-FieldMask': 'displayName,location,types,addressComponents',
      },
    }
  );

  if (!response.ok) {
    throw new Error('Failed to fetch place details');
  }

  const details = await response.json();

  return {
    name: details.displayName?.text ?? '',
    lat: details.location?.latitude ?? 0,
    lng: details.location?.longitude ?? 0,
    category: inferCategory(details.types),
    city: extractCity(details.addressComponents),
    country: extractCountry(details.addressComponents),
    placeId,
  };
}
