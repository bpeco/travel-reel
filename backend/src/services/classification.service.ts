import Anthropic from '@anthropic-ai/sdk';
import { withRetry } from '../utils/retry';
import { callTool } from './anthropic.service';
import {
  CLASSIFICATION_SYSTEM_PROMPT,
  buildClassificationUserPrompt,
} from '../prompts/classification';

export type ReelType = 'single-day' | 'multi-day' | 'destination-guide' | 'city-guide' | 'recommendations';

export interface ClassificationResult {
  reelType: ReelType;
  isTravelRelated: boolean;
  dayCount?: number;
  destinationCountry?: string;
}

const CLASSIFY_TOOL: Anthropic.Tool = {
  name: 'classify_reel',
  description: 'Classify content by whether it features identifiable real-world places',
  input_schema: {
    type: 'object',
    properties: {
      is_travel_related: {
        type: 'boolean',
        description: 'Whether the content features specific, named, real-world places that can be geocoded',
      },
      reel_type: {
        type: 'string',
        enum: ['single-day', 'multi-day', 'destination-guide', 'city-guide', 'recommendations'],
        description: 'The type of location-based content',
      },
      day_count: {
        type: ['integer', 'null'],
        description:
          'Number of days mentioned (only for multi-day reels)',
      },
      destination_country: {
        type: ['string', 'null'],
        description:
          'The main destination country in English (e.g., "Italy", "Japan"). Detect from: explicit mentions, flag emoji (🇮🇹=Italy), hashtags (#tuscany=Italy), city/region names (Florence=Italy). Null only if truly undetectable.',
      },
    },
    required: ['is_travel_related', 'reel_type'],
  },
};

export async function classifyReel(
  transcript: string,
  subtitleText?: string,
  descriptionText?: string
): Promise<ClassificationResult> {
  const result = await withRetry(
    async () => {
      const args = await callTool<{
        is_travel_related: boolean;
        reel_type: ReelType;
        day_count?: number | null;
        destination_country?: string | null;
      }>(
        CLASSIFICATION_SYSTEM_PROMPT,
        buildClassificationUserPrompt(transcript, subtitleText, descriptionText),
        CLASSIFY_TOOL
      );

      return {
        reelType: args.reel_type,
        isTravelRelated: args.is_travel_related,
        dayCount: args.day_count ?? undefined,
        destinationCountry: args.destination_country ?? undefined,
      };
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );

  return result;
}
