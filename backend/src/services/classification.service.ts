import OpenAI from 'openai';
import { getEnv } from '../config/env';
import { withRetry } from '../utils/retry';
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

let _openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: getEnv().OPENAI_API_KEY });
  }
  return _openai;
}

export async function classifyReel(
  transcript: string,
  subtitleText?: string,
  descriptionText?: string
): Promise<ClassificationResult> {
  const result = await withRetry(
    async () => {
      const response = await getOpenAI().chat.completions.create({
        model: 'gpt-4.1-mini',
        temperature: 0,
        messages: [
          {
            role: 'system',
            content: CLASSIFICATION_SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: buildClassificationUserPrompt(transcript, subtitleText, descriptionText),
          },
        ],
        tools: [
          {
            type: 'function',
            function: {
              name: 'classify_reel',
              description: 'Classify content by whether it features identifiable real-world places',
              parameters: {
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
            },
          },
        ],
        tool_choice: {
          type: 'function',
          function: { name: 'classify_reel' },
        },
      });

      const toolCalls = response.choices[0]?.message?.tool_calls;
      if (!toolCalls || toolCalls.length === 0) {
        throw new Error('No function call response from OpenAI');
      }

      const functionCall = toolCalls[0];
      if (functionCall.function.name !== 'classify_reel') {
        throw new Error(
          `Unexpected function called: ${functionCall.function.name}`
        );
      }

      const args = JSON.parse(functionCall.function.arguments) as {
        is_travel_related: boolean;
        reel_type: ReelType;
        day_count?: number | null;
        destination_country?: string | null;
      };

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

/** Reset client (for testing) */
export function resetClassificationClient(): void {
  _openai = null;
}
