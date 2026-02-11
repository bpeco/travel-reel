import '../setup';
import { extractLocations, resetClient } from '../../src/services/location-extraction.service';

const mockCreate = jest.fn();

jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
  }));
});

describe('Location Extraction Service', () => {
  beforeEach(() => {
    resetClient();
    mockCreate.mockReset();
  });

  it('should extract locations from travel transcript', async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          message: {
            tool_calls: [
              {
                function: {
                  name: 'extract_locations',
                  arguments: JSON.stringify({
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
                  }),
                },
              },
            ],
          },
        },
      ],
    });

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
        model: 'gpt-4.1-mini',
        tool_choice: {
          type: 'function',
          function: { name: 'extract_locations' },
        },
      })
    );
  });

  it('should identify non-travel reel', async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          message: {
            tool_calls: [
              {
                function: {
                  name: 'extract_locations',
                  arguments: JSON.stringify({
                    is_travel_related: false,
                    locations: [],
                  }),
                },
              },
            ],
          },
        },
      ],
    });

    const result = await extractLocations(
      'This is a video about cooking pasta at home'
    );

    expect(result.isTravelRelated).toBe(false);
    expect(result.locations).toHaveLength(0);
  });

  it('should throw error when no function call', async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          message: {
            tool_calls: [],
          },
        },
      ],
    });

    await expect(
      extractLocations('Some transcript')
    ).rejects.toThrow('No function call response from OpenAI');
  }, 15000); // Increase timeout to account for retry delays

  it('should retry on API error', async () => {
    mockCreate
      .mockRejectedValueOnce(new Error('API error'))
      .mockRejectedValueOnce(new Error('API error'))
      .mockResolvedValueOnce({
        choices: [
          {
            message: {
              tool_calls: [
                {
                  function: {
                    name: 'extract_locations',
                    arguments: JSON.stringify({
                      is_travel_related: true,
                      locations: [
                        {
                          name: 'Eiffel Tower',
                          category: 'landmark',
                                                    context: 'Visiting the Eiffel Tower in Paris',
                        },
                      ],
                    }),
                  },
                },
              ],
            },
          },
        ],
      });

    const result = await extractLocations('Visiting Paris');

    expect(result.isTravelRelated).toBe(true);
    expect(result.locations).toHaveLength(1);
    expect(mockCreate).toHaveBeenCalledTimes(3);
  }, 15000); // Increase timeout to account for retry delays (2s + 4s = 6s minimum)
});
