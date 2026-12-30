import { getEnv } from '../config/env';
import { withRetry } from '../utils/retry';
import { ResolvedLocation } from '../types/job.types';
import { mapGoogleTypeToCategory } from '../utils/categories';
import { getCountryBounds } from '../utils/country-coordinates';
import { buildPhotoLink } from '../utils/photo-link';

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
    types?: string[];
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
 * Get Google's temporary link to a photo, which doesn't include the key.
 * Returns null if the photo no longer exists; throws on any other error.
 */
export async function fetchPhotoUri(photoName: string): Promise<string | null> {
  const response = await fetch(
    `https://places.googleapis.com/v1/${photoName}/media?maxHeightPx=400&maxWidthPx=400&skipHttpRedirect=true`,
    {
      headers: { 'X-Goog-Api-Key': getEnv().GOOGLE_PLACES_API_KEY },
      signal: AbortSignal.timeout(5000),
    }
  );

  if (!response.ok) {
    // Google answers 400 both when the photo's name has expired and when the key is wrong
    const isKeyError = (await response.text()).includes('API_KEY_INVALID');
    if ((response.status === 404 || response.status === 400) && !isKeyError) return null;
    throw new Error(`Google Places returned ${response.status}`);
  }

  const { photoUri } = (await response.json()) as { photoUri?: string };
  return photoUri ?? null;
}

/**
 * Get a new photo URL for a place Google already identified.
 * Returns null if the place has no photos or no longer exists; throws on any other error.
 */
export async function fetchPlacePhotoUrl(placeId: string): Promise<string | null> {
  const response = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
    {
      headers: {
        'X-Goog-Api-Key': getEnv().GOOGLE_PLACES_API_KEY,
        // Only these fields: any other one makes the request a paid one
        'X-Goog-FieldMask': 'id,photos',
      },
      signal: AbortSignal.timeout(3000),
    }
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Google Places returned ${response.status}`);
  }

  const place = (await response.json()) as PlaceDetailsResponse;
  const photoName = place.photos?.[0]?.name;
  return photoName ? buildPhotoLink(photoName) : null;
}

/**
 * Normalize UPPERCASE location names to Title Case for better Google Places results.
 * Only activates when >70% of alphabetic chars are uppercase (e.g., "SIENA", "VAL D'ORCIA").
 * Handles common prepositions that should stay lowercase.
 */
export function normalizeLocationName(name: string): string {
  const alphaChars = name.replace(/[^a-zA-Z]/g, '');
  if (alphaChars.length === 0) return name;

  const upperCount = alphaChars.replace(/[^A-Z]/g, '').length;
  if (upperCount / alphaChars.length <= 0.7) return name;

  const lowerPrepositions = new Set([
    'd\'', 'di', 'del', 'della', 'delle', 'dello', 'degli',
    'de', 'da', 'la', 'le', 'les', 'el', 'al',
    'of', 'in', 'the', 'and', 'on', 'at',
    'e', 'a', 'o',
  ]);

  return name
    .toLowerCase()
    .split(/(\s+|(?<='))/g)
    .map((word, index) => {
      if (!word.trim()) return word;
      if (index > 0 && lowerPrepositions.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join('');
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

        // Normalize UPPERCASE names (e.g., from vision pipeline) to Title Case
        const normalizedName = normalizeLocationName(name);

        // Build query: use name only (category poisoned city/town queries, e.g. "Siena landmarks" → cathedral)
        let query = normalizedName;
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
                'places.id,places.displayName,places.location,places.primaryType,places.types,places.addressComponents,places.photos,places.rating,places.priceLevel',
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
          ? buildPhotoLink(place.photos[0].name)
          : undefined;

        // Detect if this place is a destination (city/region/country level)
        const destinationTypes = ['locality', 'administrative_area_level_1', 'administrative_area_level_2', 'administrative_area_level_3', 'country', 'colloquial_area'];
        const isDestination = place.types?.some((t) => destinationTypes.includes(t)) ?? false;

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
          ...(isDestination && { isDestination: true }),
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
            ? buildPhotoLink(place.photos[0].name)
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
