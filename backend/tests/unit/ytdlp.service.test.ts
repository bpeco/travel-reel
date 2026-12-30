import '../setup';

const mockExecFile = jest.fn();

jest.mock('child_process', () => ({
  execFile: jest.fn(),
}));

jest.mock('util', () => ({
  ...jest.requireActual('util'),
  promisify: () => mockExecFile,
}));

jest.mock('fs', () => {
  const actual = jest.requireActual('fs');
  return {
    ...actual,
    existsSync: jest.fn().mockReturnValue(true),
    promises: {
      ...actual.promises,
      mkdtemp: jest.fn().mockResolvedValue('/tmp/travel-reel-test'),
      rm: jest.fn().mockResolvedValue(undefined),
    },
  };
});

import { downloadAudio, downloadVideo } from '../../src/services/ytdlp.service';

describe('Ytdlp Service', () => {
  beforeEach(() => {
    mockExecFile.mockReset();
  });

  describe('downloadAudio', () => {
    it('should parse description, title, and contentType from Python output', async () => {
      mockExecFile.mockResolvedValue({
        stdout: JSON.stringify({
          status: 'success',
          subtitle_tier: 'none',
          subtitle_text: null,
          audio_path: '/tmp/travel-reel-test/audio.mp3',
          description: 'Check out these amazing places in Rome! 📍Colosseum 📍Pantheon',
          title: 'Rome Travel Guide',
          content_type: 'video',
        }),
      });

      const result = await downloadAudio('https://www.instagram.com/reel/test123/');

      expect(result.description).toBe('Check out these amazing places in Rome! 📍Colosseum 📍Pantheon');
      expect(result.title).toBe('Rome Travel Guide');
      expect(result.contentType).toBe('video');
      expect(result.subtitleTier).toBe('none');
      expect(result.audioPath).toBe('/tmp/travel-reel-test/audio.mp3');
    });

    it('should detect carousel content type', async () => {
      mockExecFile.mockResolvedValue({
        stdout: JSON.stringify({
          status: 'success',
          subtitle_tier: 'none',
          subtitle_text: null,
          audio_path: null,
          description: 'Best cafes in Barcelona! ☕️ 1. Satan Coffee 2. Nomad Coffee',
          title: 'Barcelona Cafes',
          content_type: 'carousel',
        }),
      });

      const result = await downloadAudio('https://www.instagram.com/p/test123/');

      expect(result.contentType).toBe('carousel');
      expect(result.audioPath).toBeNull();
      expect(result.description).toBe('Best cafes in Barcelona! ☕️ 1. Satan Coffee 2. Nomad Coffee');
    });

    it('should default to empty strings when description/title not in output', async () => {
      mockExecFile.mockResolvedValue({
        stdout: JSON.stringify({
          status: 'success',
          subtitle_tier: 'none',
          subtitle_text: null,
          audio_path: '/tmp/audio.mp3',
        }),
      });

      const result = await downloadAudio('https://www.instagram.com/reel/test/');

      expect(result.description).toBe('');
      expect(result.title).toBe('');
      expect(result.contentType).toBe('video');
    });
  });

  describe('downloadVideo', () => {
    it('should exist and be a function', () => {
      expect(typeof downloadVideo).toBe('function');
    });

    it('should return videoPath and cleanup on success', async () => {
      mockExecFile.mockResolvedValue({
        stdout: '/tmp/travel-reel-video-test/video.mp4\n',
      });

      const result = await downloadVideo('https://www.instagram.com/reel/test123/');

      expect(result.videoPath).toBe('/tmp/travel-reel-video-test/video.mp4');
      expect(typeof result.cleanup).toBe('function');
    });

    it('should pass the URL as an argument, never inside the Python code', async () => {
      mockExecFile.mockResolvedValue({ stdout: '/tmp/video.mp4\n' });
      const url = "https://www.instagram.com/reel/abc/?x=\\');print(31337)#";

      await downloadVideo(url);

      const [, args] = mockExecFile.mock.calls[0];
      expect(args[0]).toBe('-c');
      expect(args[1]).not.toContain('31337');
      expect(args.slice(2)).toContain(url);
    });

    it('should throw when video download fails', async () => {
      mockExecFile.mockResolvedValue({
        stdout: '\n',
      });

      await expect(downloadVideo('https://www.instagram.com/reel/test/')).rejects.toThrow(
        'Failed to download video'
      );
    });
  });
});
