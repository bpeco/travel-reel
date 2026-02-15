import { getEnv } from '../config/env';
import { withRetry } from '../utils/retry';
import { ResolvedLocation } from '../types/job.types';
import { mapGoogleTypeToCategory } from '../utils/categories';
import { getCountryBounds } from '../utils/country-coordinates';

interface PlacesApiResponse {
  places?: Array<{
    id: string;
    displayName: {
      text: string;
    };
    location: {
      latitude: number;
      longitude: number;
    };
    primaryType?: string;
    addressComponents?: Array<{
      longText: string;
      types: string[];
    }>;
    photos?: Array<{
      name: string;
    }>;
    rating?: number;
    priceLevel?: string;
  }>;
}

interface PlaceDetailsResponse {
  photos?: Array<{
    name: string;
  }>;
  rating?: number;
  priceLevel?: string;
}

/**
 * Convert Google's PRICE_LEVEL_* string to numeric 0-4 scale.
 */
function parsePriceLevel(priceLevel?: string): number | undefined {
  if (!priceLevel) return undefined;

  const priceLevelMap: Record<string, number> = {
    'PRICE_LEVEL_FREE': 0,
    'PRICE_LEVEL_INEXPENSIVE': 1,
    'PRICE_LEVEL_MODERATE': 2,
    'PRICE_LEVEL_EXPENSIVE': 3,
    'PRICE_LEVEL_VERY_EXPENSIVE': 4,
  };

  return priceLevelMap[priceLevel];
}

/**
 * Build photo URL from photo resource name.
 */
function buildPhotoUrl(photoName: string): string {
  const apiKey = getEnv().GOOGLE_PLACES_API_KEY;
  return `https://places.googleapis.com/v1/${photoName}/media?maxHeightPx=400&maxWidthPx=400&key=${apiKey}`;
}

export async function geocodeLocation(
  name: string,
  category?: string,
  countryBias?: string
): Promise<ResolvedLocation | null> {
  return withRetry(
    async () => {
      try {
        const apiKey = getEnv().GOOGLE_PLACES_API_KEY;

        // Build query: include category and country context for disambiguation
        let query = category ? `${name} ${category}` : name;
        if (countryBias) {
          query += `, ${countryBias}`;
        }

        const requestBody: Record<string, unknown> = {
          textQuery: query,
          maxResultCount: 1,
        };

        if (countryBias) {
          const bounds = getCountryBounds(countryBias);
          if (bounds) {
            requestBody.locationRestriction = { rectangle: bounds };
          }
        }

        const response = await fetch(
          'https://places.googleapis.com/v1/places:searchText',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask':
                'places.id,places.displayName,places.location,places.primaryType,places.addressComponents,places.photos,places.rating,places.priceLevel',
            },
            body: JSON.stringify(requestBody),
          }
        );

        if (!response.ok) {
          return null;
        }

        const data = (await response.json()) as PlacesApiResponse;

        if (!data.places || data.places.length === 0) {
          return null;
        }

        const place = data.places[0];

        // Extract city and country from address components
        let city: string | undefined;
        let country: string | undefined;

        if (place.addressComponents) {
          for (const component of place.addressComponents) {
            if (component.types.includes('locality')) {
              city = component.longText;
            }
            if (component.types.includes('country')) {
              country = component.longText;
            }
          }
        }

        // Extract photo URL from first photo if available
        const photoUrl = place.photos?.[0]?.name
          ? buildPhotoUrl(place.photos[0].name)
          : undefined;

        return {
          name: place.displayName.text,
          lat: place.location.latitude,
          lng: place.location.longitude,
          placeId: place.id,
          category: mapGoogleTypeToCategory(place.primaryType, category),
          city,
          country,
          photoUrl,
          rating: place.rating,
          priceLevel: parsePriceLevel(place.priceLevel),
        };
      } catch (error) {
        // Don't crash the pipeline - return null on error
        return null;
      }
    },
    { maxAttempts: 3, baseDelayMs: 1000 }
  );
}

export async function searchPlaces(
  query: string,
  maxResults = 5
): Promise<ResolvedLocation[]> {
  return withRetry(
    async () => {
      try {
        const apiKey = getEnv().GOOGLE_PLACES_API_KEY;

        const response = await fetch(
          'https://places.googleapis.com/v1/places:searchText',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask':
                'places.id,places.displayName,places.location,places.primaryType,places.addressComponents,places.photos,places.rating,places.priceLevel',
            },
            body: JSON.stringify({
              textQuery: query,
              maxResultCount: maxResults,
            }),
          }
        );

        if (!response.ok) {
          return [];
        }

        const data = (await response.json()) as PlacesApiResponse;

        if (!data.places || data.places.length === 0) {
          return [];
        }

        return data.places.map((place) => {
          let city: string | undefined;
          let country: string | undefined;

          if (place.addressComponents) {
            for (const component of place.addressComponents) {
              if (component.types.includes('locality')) {
                city = component.longText;
              }
              if (component.types.includes('country')) {
                country = component.longText;
              }
            }
          }

          const photoUrl = place.photos?.[0]?.name
            ? buildPhotoUrl(place.photos[0].name)
            : undefined;

          return {
            name: place.displayName.text,
            lat: place.location.latitude,
            lng: place.location.longitude,
            placeId: place.id,
            category: mapGoogleTypeToCategory(place.primaryType),
            city,
            country,
            photoUrl,
            rating: place.rating,
            priceLevel: parsePriceLevel(place.priceLevel),
          };
        });
      } catch {
        return [];
      }
    },
    { maxAttempts: 3, baseDelayMs: 1000 }
  );
}
