import Anthropic from '@anthropic-ai/sdk';
import { withRetry } from '../utils/retry';
import { callTool } from './anthropic.service';
import { ReelType } from './classification.service';
import {
  LOCATION_EXTRACTION_SYSTEM_PROMPT,
  buildLocationExtractionUserPrompt,
  MULTI_DAY_EXTRACTION_SYSTEM_PROMPT,
  buildMultiDayExtractionUserPrompt,
  DESTINATION_GUIDE_EXTRACTION_SYSTEM_PROMPT,
  buildDestinationGuideExtractionUserPrompt,
  RECOMMENDATIONS_EXTRACTION_SYSTEM_PROMPT,
  buildRecommendationsExtractionUserPrompt,
} from '../prompts/location-extraction';

export interface ExtractedLocationItem {
  name: string;
  category: string;
  context: string;
  dayNumber?: number;
}

export interface ExtractedDestinationItem {
  name: string;
  country: string;
  suggestedDays: number;
  highlights: string[];
  context: string;
}

export interface ExtractedRecommendationItem {
  name: string;
  category: string;
  creatorTip: string;
}

export interface ExtractionResult {
  isTravelRelated: boolean;
  locations: ExtractedLocationItem[];
  destinations?: ExtractedDestinationItem[];
  recommendations?: ExtractedRecommendationItem[];
  recommendedStartLocationName?: string;
  city?: string;
  country?: string;
}

// --- Single-day extraction (existing behavior) ---

const SINGLE_DAY_TOOL: Anthropic.Tool = {
  name: 'extract_locations',
  description: 'Extract travel locations from a video transcript',
  input_schema: {
    type: 'object',
    properties: {
      is_travel_related: {
        type: 'boolean',
        description: 'Whether the transcript is about travel',
      },
      locations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Exact name of the location',
            },
            category: {
              type: 'string',
              enum: ['gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature'],
              description:
                'Category of the place',
            },
            context: {
              type: 'string',
              description:
                'A concise description of the place itself based on what the creator mentioned. Write in third person about the place, never in first person. Empty string if nothing specific was said.',
            },
          },
          required: ['name', 'category', 'context'],
        },
      },
      recommended_start: {
        type: 'string',
        description:
          'The name of the location that should be the recommended starting point - the most iconic or must-see attraction. Must match exactly one of the location names in the locations array. Null if no locations or unclear.',
      },
    },
    required: ['is_travel_related', 'locations'],
  },
};

// --- Multi-day extraction tool ---

const MULTI_DAY_TOOL: Anthropic.Tool = {
  name: 'extract_locations',
  description: 'Extract travel locations from a multi-day trip transcript, grouped by day',
  input_schema: {
    type: 'object',
    properties: {
      is_travel_related: {
        type: 'boolean',
        description: 'Whether the transcript is about travel',
      },
      locations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Exact name of the location',
            },
            category: {
              type: 'string',
              enum: ['gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature'],
              description:
                'Category of the place',
            },
            context: {
              type: 'string',
              description:
                'A concise description of the place itself based on what the creator mentioned. Write in third person about the place, never in first person. Empty string if nothing specific was said.',
            },
            day_number: {
              type: 'integer',
              description: 'The day number this location belongs to (1-based)',
            },
          },
          required: ['name', 'category', 'context', 'day_number'],
        },
      },
      recommended_starts_by_day: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            day_number: {
              type: 'integer',
              description: 'The day number (1-based)',
            },
            location_name: {
              type: 'string',
              description:
                'The name of the location that should be the recommended starting point for this day - the most iconic or must-see attraction. Must match exactly one of the location names for this day. Null if no locations or unclear.',
            },
          },
          required: ['day_number', 'location_name'],
        },
        description: 'Recommended starting location for each day',
      },
    },
    required: ['is_travel_related', 'locations'],
  },
};

// --- Destination-guide extraction tool ---

const DESTINATION_GUIDE_TOOL: Anthropic.Tool = {
  name: 'extract_destinations',
  description: 'Extract destination cities/towns/regions from a travel guide transcript',
  input_schema: {
    type: 'object',
    properties: {
      is_travel_related: {
        type: 'boolean',
        description: 'Whether the transcript is about travel',
      },
      destinations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'City/town/region name (include country for disambiguation)',
            },
            country: {
              type: 'string',
              description: 'The country this destination belongs to',
            },
            context: {
              type: 'string',
              description: 'Concise tip or recommendation about this destination',
            },
          },
          required: ['name', 'country', 'context'],
        },
      },
    },
    required: ['is_travel_related', 'destinations'],
  },
};

// --- Recommendations extraction tool ---

const RECOMMENDATIONS_TOOL: Anthropic.Tool = {
  name: 'extract_recommendations',
  description: 'Extract recommended places from a curated list or recommendations transcript',
  input_schema: {
    type: 'object',
    properties: {
      is_travel_related: {
        type: 'boolean',
        description: 'Whether the transcript is about travel',
      },
      places: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'The exact name of the place',
            },
            category: {
              type: 'string',
              enum: ['gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature'],
              description: 'The category of the place',
            },
            creator_tip: {
              type: 'string',
              description: 'A concise description of the place itself based on what the creator mentioned. Write in third person about the place (e.g., "Known for affordable beers and a classic atmosphere"), never in first person. Empty string if nothing specific was said.',
            },
          },
          required: ['name', 'category'],
        },
      },
      city: {
        type: 'string',
        description: 'The city these places are in (if mentioned or can be inferred)',
      },
      country: {
        type: 'string',
        description: 'The country these places are in',
      },
    },
    required: ['is_travel_related', 'places'],
  },
};

export async function extractLocations(
  transcript: string,
  reelType: ReelType = 'single-day',
  country?: string,
  dayCount?: number,
  subtitleText?: string,
  descriptionText?: string
): Promise<ExtractionResult> {
  if (reelType === 'destination-guide') {
    return extractDestinations(transcript, country, subtitleText, descriptionText);
  }

  if (reelType === 'city-guide') {
    return extractRecommendations(transcript, country, subtitleText, descriptionText);
  }

  if (reelType === 'recommendations') {
    return extractRecommendations(transcript, country, subtitleText, descriptionText);
  }

  const isMultiDay = reelType === 'multi-day';
  const systemPrompt = isMultiDay
    ? MULTI_DAY_EXTRACTION_SYSTEM_PROMPT
    : LOCATION_EXTRACTION_SYSTEM_PROMPT;
  const userPrompt = isMultiDay
    ? buildMultiDayExtractionUserPrompt(transcript, country, dayCount, subtitleText, descriptionText)
    : buildLocationExtractionUserPrompt(transcript, country, subtitleText, descriptionText);
  const tool = isMultiDay ? MULTI_DAY_TOOL : SINGLE_DAY_TOOL;

  const result = await withRetry(
    async () => {
      const args = await callTool<{
        is_travel_related: boolean;
        locations: Array<{
          name: string;
          category: string;
          context: string;
          day_number?: number;
        }>;
        recommended_start?: string | null;
        recommended_starts_by_day?: Array<{
          day_number: number;
          location_name: string | null;
        }>;
      }>(
        systemPrompt,
        userPrompt,
        tool
      );

      // Validate recommended_start (single-day) or recommended_starts_by_day (multi-day)
      let validatedRecommendedStart: string | undefined;

      if (isMultiDay && args.recommended_starts_by_day && args.recommended_starts_by_day.length > 0) {
        // Multi-day validation: validate each day's recommended start
        // For now, just validate and log - the current return structure doesn't support per-day recommendations
        args.recommended_starts_by_day.forEach((dayRec) => {
          const dayLocations = args.locations.filter((loc) => loc.day_number === dayRec.day_number);
          const dayLocationNames = dayLocations.map((loc) => loc.name);

          if (dayRec.location_name && !dayLocationNames.includes(dayRec.location_name)) {
            console.warn(
              `[Location Extraction] Multi-day: LLM returned recommended_start="${dayRec.location_name}" for day ${dayRec.day_number} which does not match any extracted location for that day.`
            );
          }
        });

        // Use the first day's recommendation as the overall recommended start (if valid)
        const firstDayRec = args.recommended_starts_by_day[0];
        const firstDayLocations = args.locations.filter((loc) => loc.day_number === firstDayRec.day_number);
        const firstDayLocationNames = firstDayLocations.map((loc) => loc.name);

        if (firstDayRec.location_name && firstDayLocationNames.includes(firstDayRec.location_name)) {
          validatedRecommendedStart = firstDayRec.location_name;
        }
      } else if (args.recommended_start && args.locations.length > 0) {
        // Single-day validation
        const locationNames = args.locations.map((loc) => loc.name);
        if (locationNames.includes(args.recommended_start)) {
          // Valid match
          validatedRecommendedStart = args.recommended_start;
        } else {
          // No match - apply fallback logic
          console.warn(
            `[Location Extraction] LLM returned recommended_start="${args.recommended_start}" which does not match any extracted location. Applying fallback.`
          );

          // Priority categories for tourist attractions
          const priorityCategories = ['landmark', 'museum', 'monument', 'beach', 'park'];

          // Try to find a location with a priority category
          const priorityLocation = args.locations.find((loc) =>
            priorityCategories.includes(loc.category.toLowerCase())
          );

          if (priorityLocation) {
            validatedRecommendedStart = priorityLocation.name;
            console.warn(
              `[Location Extraction] Fallback: using first priority category location "${validatedRecommendedStart}"`
            );
          } else if (args.locations.length > 0) {
            // Fallback to first location
            validatedRecommendedStart = args.locations[0].name;
            console.warn(
              `[Location Extraction] Fallback: using first location "${validatedRecommendedStart}"`
            );
          } else {
            // No locations available
            validatedRecommendedStart = undefined;
          }
        }
      }

      return {
        isTravelRelated: args.is_travel_related,
        locations: args.locations.map((loc) => ({
          name: loc.name,
          category: loc.category,
          context: loc.context,
          dayNumber: loc.day_number,
        })),
        recommendedStartLocationName: validatedRecommendedStart,
      };
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );

  return result;
}

async function extractDestinations(
  transcript: string,
  country?: string,
  subtitleText?: string,
  descriptionText?: string
): Promise<ExtractionResult> {
  const result = await withRetry(
    async () => {
      const args = await callTool<{
        is_travel_related: boolean;
        destinations: Array<{
          name: string;
          country: string;
          context: string;
        }>;
      }>(
        DESTINATION_GUIDE_EXTRACTION_SYSTEM_PROMPT,
        buildDestinationGuideExtractionUserPrompt(transcript, country, subtitleText, descriptionText),
        DESTINATION_GUIDE_TOOL
      );

      // Map destinations into the locations array format for geocoding,
      // and also return them as destinations for metadata
      const destinations: ExtractedDestinationItem[] = args.destinations.map((d) => ({
        name: d.name,
        country: d.country,
        suggestedDays: 1,
        highlights: [],
        context: d.context,
      }));

      const locations: ExtractedLocationItem[] = args.destinations.map((d) => ({
        name: d.name,
        category: 'landmarks', // cities geocode best as landmarks
        context: d.context,
      }));

      return {
        isTravelRelated: args.is_travel_related,
        locations,
        destinations,
      };
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );

  return result;
}

async function extractRecommendations(
  transcript: string,
  country?: string,
  subtitleText?: string,
  descriptionText?: string
): Promise<ExtractionResult> {
  const result = await withRetry(
    async () => {
      const args = await callTool<{
        is_travel_related: boolean;
        places: Array<{
          name: string;
          category: string;
          creator_tip?: string;
        }>;
        city?: string;
        country?: string;
      }>(
        RECOMMENDATIONS_EXTRACTION_SYSTEM_PROMPT,
        buildRecommendationsExtractionUserPrompt(transcript, country, subtitleText, descriptionText),
        RECOMMENDATIONS_TOOL
      );

      // Map recommendations into both the recommendations array (for metadata)
      // and locations array (for geocoding)
      const recommendations: ExtractedRecommendationItem[] = args.places.map((p) => ({
        name: p.name,
        category: p.category,
        creatorTip: p.creator_tip ?? '',
      }));

      // Categories now match directly — LLM returns valid app categories
      const locations: ExtractedLocationItem[] = args.places.map((p) => ({
        name: p.name,
        category: p.category,
        context: p.creator_tip ?? '',
      }));

      return {
        isTravelRelated: args.is_travel_related,
        locations,
        recommendations,
        city: args.city,
        country: args.country,
      };
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );

  return result;
}
