import OpenAI from 'openai';
import { getEnv } from '../config/env';
import { withRetry } from '../utils/retry';
import {
  LOCATION_EXTRACTION_SYSTEM_PROMPT,
  buildLocationExtractionUserPrompt,
} from '../prompts/location-extraction';

let _openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: getEnv().OPENAI_API_KEY });
  }
  return _openai;
}

export interface ExtractionResult {
  isTravelRelated: boolean;
  locations: Array<{
    name: string;
    category: string;
    context: string;
  }>;
}

export async function extractLocations(
  transcript: string,
  country?: string
): Promise<ExtractionResult> {
  const result = await withRetry(
    async () => {
      const response = await getOpenAI().chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: LOCATION_EXTRACTION_SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: buildLocationExtractionUserPrompt(transcript, country),
          },
        ],
        tools: [
          {
            type: 'function',
            function: {
              name: 'extract_locations',
              description: 'Extract travel locations from a video transcript',
              parameters: {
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
                          description:
                            'Category: restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, or other',
                        },
                        context: {
                          type: 'string',
                          description:
                            'A concise tip or recommendation the video creator mentioned about this place. Empty string if nothing specific was said.',
                        },
                      },
                      required: ['name', 'category', 'context'],
                    },
                  },
                },
                required: ['is_travel_related', 'locations'],
              },
            },
          },
        ],
        tool_choice: {
          type: 'function',
          function: { name: 'extract_locations' },
        },
      });

      // Extract function call result
      const toolCalls = response.choices[0]?.message?.tool_calls;

      if (!toolCalls || toolCalls.length === 0) {
        throw new Error('No function call response from OpenAI');
      }

      const functionCall = toolCalls[0];
      if (functionCall.function.name !== 'extract_locations') {
        throw new Error(
          `Unexpected function called: ${functionCall.function.name}`
        );
      }

      // Parse the JSON arguments
      const args = JSON.parse(functionCall.function.arguments) as {
        is_travel_related: boolean;
        locations: Array<{
          name: string;
          category: string;
          context: string;
        }>;
      };

      return {
        isTravelRelated: args.is_travel_related,
        locations: args.locations,
      };
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );

  return result;
}

/** Reset client (for testing) */
export function resetClient(): void {
  _openai = null;
}
