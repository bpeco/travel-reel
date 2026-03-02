import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import OpenAI from 'openai';
import { getEnv } from '../config/env';

const execFileAsync = promisify(execFile);

let _openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: getEnv().OPENAI_API_KEY });
  }
  return _openai;
}

const VISION_SYSTEM_PROMPT = `You are analyzing frames from a travel video/reel. Extract ALL visible text overlay from each frame.
Focus on:
- Location names, place names, restaurant names, hotel names
- Day labels (e.g., "Day 1", "Day 2")
- Activity descriptions or travel tips
- City names, country names, region names

Ignore:
- Watermarks and usernames (@handles)
- Music lyrics or song titles
- Platform UI elements (like, share, comment buttons)
- Decorative text that is not informational

Return the extracted text organized chronologically (by frame order).
Deduplicate text that appears in multiple consecutive frames.
Format: plain text, one item per line. If a frame has a day label, start a new section with that label.`;

export async function extractFrames(
  videoPath: string,
  intervalSeconds = 1
): Promise<{ framePaths: string[]; cleanup: () => Promise<void> }> {
  const tmpDir = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), 'travel-reel-frames-')
  );

  const cleanup = async () => {
    try {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  };

  try {
    const outputPattern = path.join(tmpDir, 'frame_%03d.jpg');

    console.log(`[Vision] Extracting frames from video (every ${intervalSeconds}s)...`);

    await execFileAsync('ffmpeg', [
      '-i', videoPath,
      '-vf', `fps=1/${intervalSeconds}`,
      '-q:v', '2',
      '-frames:v', '30',
      outputPattern,
    ], { timeout: 60_000 });

    // Read the generated frame files
    const files = await fs.promises.readdir(tmpDir);
    const framePaths = files
      .filter((f) => f.endsWith('.jpg'))
      .sort()
      .map((f) => path.join(tmpDir, f));

    console.log(`[Vision] Extracted ${framePaths.length} frames`);
    return { framePaths, cleanup };
  } catch (error) {
    // ffmpeg failed — return empty array (graceful degradation)
    console.warn(`[Vision] ffmpeg frame extraction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return { framePaths: [], cleanup };
  }
}

export async function extractOverlayText(framePaths: string[]): Promise<string> {
  if (framePaths.length === 0) return '';

  try {
    // Read each frame as base64 and build content blocks
    const imageContents: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [];

    for (const framePath of framePaths) {
      const imageBuffer = await fs.promises.readFile(framePath);
      const base64 = imageBuffer.toString('base64');
      imageContents.push({
        type: 'image_url',
        image_url: {
          url: `data:image/jpeg;base64,${base64}`,
        },
      });
    }

    console.log(`[Vision] Sending ${framePaths.length} frames to gpt-4.1-mini vision...`);

    const response = await getOpenAI().chat.completions.create({
      model: 'gpt-4.1-mini',
      temperature: 0,
      max_tokens: 1000,
      messages: [
        { role: 'system', content: VISION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Extract all visible text overlay from these ${framePaths.length} video frames:` },
            ...imageContents,
          ],
        },
      ],
    });

    const overlayText = response.choices[0]?.message?.content?.trim() || '';
    const tokens = response.usage;
    console.log(`[Vision] GPT response (${tokens?.prompt_tokens ?? '?'} input tokens, ${tokens?.completion_tokens ?? '?'} output tokens):`);
    console.log(`[Vision] --- Overlay Text Start ---`);
    console.log(overlayText || '(empty)');
    console.log(`[Vision] --- Overlay Text End ---`);
    return overlayText;
  } catch (error) {
    // API call failed — return empty string (graceful degradation)
    console.error(`[Vision] GPT vision API call failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return '';
  }
}

/** Reset client (for testing) */
export function resetVisionClient(): void {
  _openai = null;
}
