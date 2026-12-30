import '../setup';
import { extractLocations } from '../../src/services/location-extraction.service';
import { resetAnthropicClient } from '../../src/services/anthropic.service';

const mockCreate = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
  return jest.fn().mockImplementation(() => ({ messages: { create: mockCreate } }));
});

/** A Claude response that calls the extraction tool with `input` */
const toolResponse = (input: Record<string, unknown>) => ({
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', id: 'toolu_1', name: 'extract_locations', input }],
});

describe('Location Extraction Service', () => {
  beforeEach(() => {
    resetAnthropicClient();
    mockCreate.mockReset();
    // Run retry waits immediately: the retries still happen, without the real 2s + 4s pauses
    jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn();
      return 0;
    }) as unknown as typeof setTimeout);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should extract locations from travel transcript', async () => {
    mockCreate.mockResolvedValue(toolResponse({
      is_travel_related: true,
      locations: [
        {
          name: 'Ichiran Ramen',
          category: 'restaurant',
                                  context: 'Check out this amazing restaurant in Tokyo',
        },
        {
          name: 'Tokyo Tower',
          category: 'landmark',
                                  context: 'We visited the famous Tokyo Tower',
        },
      ],
    }));

    const result = await extractLocations(
      'Check out this amazing restaurant in Tokyo called Ichiran Ramen and we visited Tokyo Tower'
    );

    expect(result.isTravelRelated).toBe(true);
    expect(result.locations).toHaveLength(2);
    expect(result.locations[0]).toEqual({
      name: 'Ichiran Ramen',
      category: 'restaurant',
            context: 'Check out this amazing restaurant in Tokyo',
    });
    expect(result.locations[1]).toEqual({
      name: 'Tokyo Tower',
      category: 'landmark',
            context: 'We visited the famous Tokyo Tower',
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-haiku-5-5',
        tool_choice: { type: 'tool', name: 'extract_locations' },
      })
    );
  });

  it('should identify non-travel reel', async () => {
    mockCreate.mockResolvedValue(toolResponse({
      is_travel_related: false,
      locations: [],
    }));

    const result = await extractLocations(
      'This is a video about cooking pasta at home'
    );

    expect(result.isTravelRelated).toBe(false);
    expect(result.locations).toHaveLength(0);
  });

  it('should throw error when Claude does not call the tool', async () => {
    mockCreate.mockResolvedValue({ stop_reason: 'refusal', content: [] });

    await expect(extractLocations('Some transcript')).rejects.toThrow(
      'Claude returned no complete extract_locations call (stop_reason: refusal)'
    );
  });

  it('should not use arguments cut off by the token limit', async () => {
    mockCreate
      .mockResolvedValueOnce({
        ...toolResponse({ is_travel_related: true, locations: [] }),
        stop_reason: 'max_tokens',
      })
      .mockResolvedValueOnce(
        toolResponse({
          is_travel_related: true,
          locations: [{ name: 'Pantheon', category: 'landmarks', context: '' }],
        })
      );

    const result = await extractLocations('Visiting Rome');

    expect(result.locations.map((l) => l.name)).toEqual(['Pantheon']);
  });

  it('should retry on API error', async () => {
    mockCreate
      .mockRejectedValueOnce(new Error('API error'))
      .mockRejectedValueOnce(new Error('API error'))
      .mockResolvedValueOnce(toolResponse({
        is_travel_related: true,
        locations: [
          {
            name: 'Eiffel Tower',
            category: 'landmark',
                                      context: 'Visiting the Eiffel Tower in Paris',
          },
        ],
      }));

    const result = await extractLocations('Visiting Paris');

    expect(result.isTravelRelated).toBe(true);
    expect(result.locations).toHaveLength(1);
    expect(mockCreate).toHaveBeenCalledTimes(3);
  });
});
