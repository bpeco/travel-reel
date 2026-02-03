import OpenAI from 'openai';
import * as fs from 'fs';
import { getEnv } from '../config/env';
import { withRetry } from '../utils/retry';

let _openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: getEnv().OPENAI_API_KEY });
  }
  return _openai;
}

export async function transcribeAudio(audioPath: string): Promise<string> {
  const fileStream = fs.createReadStream(audioPath);

  const transcript = await withRetry(
    async () => {
      const response = await getOpenAI().audio.transcriptions.create({
        model: 'whisper-1',
        file: fileStream,
        response_format: 'text',
      });
      return response as unknown as string;
    },
    { maxAttempts: 3, baseDelayMs: 2000 }
  );

  if (!transcript || transcript.trim().length === 0) {
    throw new Error('Transcription returned empty result');
  }

  return transcript.trim();
}

/** Reset client (for testing) */
export function resetWhisperClient(): void {
  _openai = null;
}
