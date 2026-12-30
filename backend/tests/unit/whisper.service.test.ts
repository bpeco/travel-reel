import '../setup';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const mockCreate = jest.fn();

jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    audio: { transcriptions: { create: mockCreate } },
  }));
});

import { resetWhisperClient, transcribeAudio } from '../../src/services/whisper.service';

/** Read the uploaded file like the real client does. A used-up stream yields ''. */
async function readUpload(params: { file: fs.ReadStream }): Promise<string> {
  let data = '';
  for await (const chunk of params.file) data += chunk;
  return data;
}

describe('Whisper Service', () => {
  let dir: string;
  let audioPath: string;

  beforeEach(() => {
    resetWhisperClient();
    mockCreate.mockReset();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whisper-test-'));
    audioPath = path.join(dir, 'audio.mp3');
    fs.writeFileSync(audioPath, 'fake-audio');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('should transcribe with gpt-transcribe and trim the text', async () => {
    mockCreate.mockImplementation(async (params) => {
      expect(await readUpload(params)).toBe('fake-audio');
      return { text: ' Welcome to Rome \n' };
    });

    await expect(transcribeAudio(audioPath)).resolves.toBe('Welcome to Rome');
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gpt-transcribe', response_format: 'json' })
    );
  });

  it('should return an empty string when nobody speaks', async () => {
    mockCreate.mockImplementation(async (params) => {
      await readUpload(params);
      return { text: '' };
    });

    await expect(transcribeAudio(audioPath)).resolves.toBe('');
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('should send the whole file again when it retries', async () => {
    const uploads: string[] = [];
    mockCreate.mockImplementation(async (params) => {
      uploads.push(await readUpload(params));
      if (uploads.length === 1) throw new Error('API error');
      return { text: 'Welcome to Rome' };
    });
    // Skip the wait between retries
    const realSetTimeout = global.setTimeout;
    jest
      .spyOn(global, 'setTimeout')
      .mockImplementation(((fn: () => void) => realSetTimeout(fn, 0)) as typeof setTimeout);

    await expect(transcribeAudio(audioPath)).resolves.toBe('Welcome to Rome');
    expect(uploads).toEqual(['fake-audio', 'fake-audio']);
  });
});
