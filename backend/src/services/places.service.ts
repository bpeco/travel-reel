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
  }>;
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
        const query = category ? `${name} ${category}` : name;

        const requestBody: Record<string, unknown> = {
          textQuery: query,
          maxResultCount: 1,
        };

        if (countryBias) {
          const bounds = getCountryBounds(countryBias);
          if (bounds) {
            requestBody.locationBias = { rectangle: bounds };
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
                'places.id,places.displayName,places.location,places.primaryType,places.addressComponents',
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

        return {
          name: place.displayName.text,
          lat: place.location.latitude,
          lng: place.location.longitude,
          placeId: place.id,
          category: mapGoogleTypeToCategory(place.primaryType, category),
          city,
          country,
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
                'places.id,places.displayName,places.location,places.primaryType,places.addressComponents',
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

          return {
            name: place.displayName.text,
            lat: place.location.latitude,
            lng: place.location.longitude,
            placeId: place.id,
            category: mapGoogleTypeToCategory(place.primaryType),
            city,
            country,
          };
        });
      } catch {
        return [];
      }
    },
    { maxAttempts: 3, baseDelayMs: 1000 }
  );
}
