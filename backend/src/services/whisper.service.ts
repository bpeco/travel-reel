import OpenAI from 'openai';
import * as fs from 'fs';
import { getEnv } from '../config/env';
import { TRANSCRIPTION_MODEL } from '../config/models';
import { withRetry } from '../utils/retry';

let _openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: getEnv().OPENAI_API_KEY });
  }
  return _openai;
}

/** Transcribe an audio file. Returns '' when nobody speaks, e.g. music-only reels. */
export async function transcribeAudio(audioPath: string): Promise<string> {
  return withRetry(
    async () => {
      const response = await getOpenAI().audio.transcriptions.create({
        model: TRANSCRIPTION_MODEL,
        // A stream can only be read once, so each attempt needs its own
        file: fs.createReadStream(audioPath),
        response_format: 'json',
      });
      return response.text.trim();
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );
}

/** Reset client (for testing) */
export function resetWhisperClient(): void {
  _openai = null;
}
