import '../setup';

const mockExecFileAsync = jest.fn();
const mockCreate = jest.fn();

// Mock child_process + util before any imports
jest.mock('child_process', () => ({
  execFile: jest.fn(),
}));

jest.mock('util', () => ({
  ...jest.requireActual('util'),
  promisify: () => mockExecFileAsync,
}));

jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
  }));
});

// Mock fs
const mockMkdtemp = jest.fn().mockResolvedValue('/tmp/travel-reel-frames-abc123');
const mockReaddir = jest.fn().mockResolvedValue([]);
const mockReadFile = jest.fn().mockResolvedValue(Buffer.from('fake-image-data'));
const mockRm = jest.fn().mockResolvedValue(undefined);

jest.mock('fs', () => {
  const actual = jest.requireActual('fs');
  return {
    ...actual,
    promises: {
      ...actual.promises,
      mkdtemp: (...args: unknown[]) => mockMkdtemp(...args),
      readdir: (...args: unknown[]) => mockReaddir(...args),
      readFile: (...args: unknown[]) => mockReadFile(...args),
      rm: (...args: unknown[]) => mockRm(...args),
    },
  };
});

import { extractFrames, extractOverlayText, resetVisionClient } from '../../src/services/vision.service';

describe('Vision Service', () => {
  beforeEach(() => {
    resetVisionClient();
    mockCreate.mockReset();
    mockExecFileAsync.mockReset();
    mockReaddir.mockReset().mockResolvedValue([]);
    mockReadFile.mockReset().mockResolvedValue(Buffer.from('fake-image-data'));
    mockRm.mockReset().mockResolvedValue(undefined);
    mockMkdtemp.mockReset().mockResolvedValue('/tmp/travel-reel-frames-abc123');
  });

  describe('extractFrames', () => {
    it('should return empty array when ffmpeg fails', async () => {
      mockExecFileAsync.mockRejectedValue(new Error('ffmpeg not found'));

      const { framePaths, cleanup } = await extractFrames('/nonexistent/video.mp4');

      expect(framePaths).toEqual([]);
      expect(typeof cleanup).toBe('function');
      await cleanup();
    });

    it('should return frame paths when ffmpeg succeeds', async () => {
      mockExecFileAsync.mockResolvedValue({ stdout: '', stderr: '' });
      mockReaddir.mockResolvedValue(['frame_001.jpg', 'frame_002.jpg', 'frame_003.jpg']);

      const { framePaths, cleanup } = await extractFrames('/tmp/video.mp4');

      expect(framePaths).toHaveLength(3);
      expect(framePaths[0]).toContain('frame_001.jpg');
      expect(framePaths[1]).toContain('frame_002.jpg');
      expect(framePaths[2]).toContain('frame_003.jpg');
      await cleanup();
    });

    it('cleanup function should call rm', async () => {
      mockExecFileAsync.mockRejectedValue(new Error('ffmpeg not found'));

      const { cleanup } = await extractFrames('/tmp/video.mp4');
      await cleanup();

      expect(mockRm).toHaveBeenCalled();
    });
  });

  describe('extractOverlayText', () => {
    it('should return empty string for empty frame paths', async () => {
      const result = await extractOverlayText([]);

      expect(result).toBe('');
      expect(mockCreate).not.toHaveBeenCalled();
    });

    it('should call OpenAI with image content blocks', async () => {
      mockCreate.mockResolvedValue({
        choices: [
          {
            message: {
              content: 'Day 1\nColosseum\nPantheon\nTrevi Fountain',
            },
          },
        ],
      });

      const result = await extractOverlayText(['/tmp/frame_001.jpg', '/tmp/frame_002.jpg']);

      expect(result).toBe('Day 1\nColosseum\nPantheon\nTrevi Fountain');
      expect(mockCreate).toHaveBeenCalledTimes(1);

      const callArgs = mockCreate.mock.calls[0][0];
      expect(callArgs.model).toBe('gpt-4.1-mini');
      expect(callArgs.temperature).toBe(0);
      expect(callArgs.max_tokens).toBe(1000);

      // Verify messages contain image content blocks
      const userMessage = callArgs.messages[1];
      expect(userMessage.role).toBe('user');
      expect(Array.isArray(userMessage.content)).toBe(true);
      // Text block + 2 image blocks
      expect(userMessage.content).toHaveLength(3);
      expect(userMessage.content[0].type).toBe('text');
      expect(userMessage.content[1].type).toBe('image_url');
      expect(userMessage.content[2].type).toBe('image_url');
    });

    it('should return empty string when API call fails', async () => {
      mockCreate.mockRejectedValue(new Error('API error'));

      const result = await extractOverlayText(['/tmp/frame_001.jpg']);

      expect(result).toBe('');
    });

    it('should return empty string when response has no content', async () => {
      mockCreate.mockResolvedValue({
        choices: [{ message: { content: null } }],
      });

      const result = await extractOverlayText(['/tmp/frame_001.jpg']);

      expect(result).toBe('');
    });
  });
});
