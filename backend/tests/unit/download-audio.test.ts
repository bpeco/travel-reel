import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const script = path.join(__dirname, '../../src/scripts/download_audio.py');
const stub = path.join(__dirname, '../fixtures/yt_dlp_stub');
const video = { formats: [{ format_id: '1' }] };
const photo = { formats: [] };

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'download-audio-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function run(info: object) {
  const output = execFileSync('python3', [script, 'https://www.instagram.com/p/CODE/', dir], {
    env: {
      ...process.env,
      PYTHONPATH: stub,
      PYTHONDONTWRITEBYTECODE: '1',
      YTDLP_STUB_INFO: JSON.stringify(info),
    },
    encoding: 'utf-8',
  });
  return JSON.parse(output);
}

describe('download_audio.py', () => {
  it.each([
    ['only photos', [photo, photo]],
    ['a photo first and a video later', [photo, video]],
    ['no entries', []],
  ])('uses the description of a carousel with %s', (_name, entries) => {
    expect(run({ _type: 'playlist', description: 'Day 1: Rome', entries })).toMatchObject({
      status: 'success',
      content_type: 'carousel',
      description: 'Day 1: Rome',
      audio_path: null,
    });
  });

  it.each([
    ['a reel', { description: 'Rome', ...video }],
    ['a carousel that starts with a video', { _type: 'playlist', description: 'Rome', entries: [video, video] }],
  ])('downloads the audio of %s', (_name, info) => {
    const result = run(info);
    expect(result).toMatchObject({ status: 'success', content_type: 'video', description: 'Rome' });
    expect(result.audio_path).toContain('audio.mp3');
  });

  it('still reports an error when a reel has no video', () => {
    expect(run({ description: 'Rome', ...photo })).toMatchObject({ status: 'error', error_type: 'download_failed' });
  });
});
