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

describe('Location Extraction - recommended_start Validation', () => {
  beforeEach(() => {
    resetAnthropicClient();
    mockCreate.mockReset();
  });

  it('should use recommended_start when it matches an extracted location', async () => {
    mockCreate.mockResolvedValue(toolResponse({
      is_travel_related: true,
      locations: [
        { name: 'Eiffel Tower', category: 'landmark', context: 'Iconic monument' },
        { name: 'Louvre Museum', category: 'museum', context: 'Famous art museum' },
      ],
      recommended_start: 'Eiffel Tower',
    }));

    const result = await extractLocations('Sample transcript', 'single-day', 'France');

    expect(result.recommendedStartLocationName).toBe('Eiffel Tower');
    expect(result.locations).toHaveLength(2);
  });

  it('should apply fallback when recommended_start does not match any location', async () => {
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

    mockCreate.mockResolvedValue(toolResponse({
      is_travel_related: true,
      locations: [
        { name: 'Notre Dame', category: 'landmark', context: 'Historic cathedral' },
        { name: 'Le Marais', category: 'restaurant', context: 'Trendy restaurant' },
      ],
      recommended_start: 'Eiffel Tower', // Does NOT match
    }));

    const result = await extractLocations('Sample transcript', 'single-day', 'France');

    // Should fallback to first location with priority category (landmark)
    expect(result.recommendedStartLocationName).toBe('Notre Dame');
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('does not match any extracted location')
    );
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Fallback: using first priority category location')
    );

    consoleWarnSpy.mockRestore();
  });

  it('should fallback to first location when no priority category exists', async () => {
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

    mockCreate.mockResolvedValue(toolResponse({
      is_travel_related: true,
      locations: [
        { name: 'Cafe Rouge', category: 'cafe', context: 'Nice cafe' },
        { name: 'Book Store', category: 'shop', context: 'Local bookshop' },
      ],
      recommended_start: 'Eiffel Tower', // Does NOT match
    }));

    const result = await extractLocations('Sample transcript', 'single-day', 'France');

    // Should fallback to first location in list
    expect(result.recommendedStartLocationName).toBe('Cafe Rouge');
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Fallback: using first location')
    );

    consoleWarnSpy.mockRestore();
  });

  it('should return undefined when recommended_start is invalid and no locations exist', async () => {
    mockCreate.mockResolvedValue(toolResponse({
      is_travel_related: true,
      locations: [],
      recommended_start: 'Eiffel Tower',
    }));

    const result = await extractLocations('Sample transcript', 'single-day', 'France');

    expect(result.recommendedStartLocationName).toBeUndefined();
    expect(result.locations).toHaveLength(0);
  });
});
