import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import Anthropic from '@anthropic-ai/sdk';
import { TEXT_MODEL } from '../config/models';
import { getAnthropic, MAX_OUTPUT_TOKENS } from './anthropic.service';

const execFileAsync = promisify(execFile);

const VISION_SYSTEM_PROMPT = `You are analyzing frames from a travel video/reel. Extract ALL visible text overlay from each frame.
Focus on:
- Location names, place names, restaurant names, hotel names
- Day labels (e.g., "Day 1", "Day 2")
- Activity descriptions or travel tips
- City names, country names, region names

EXCLUDE from output (do NOT include any of these):
- Watermarks: text that appears in the SAME position across multiple frames is a watermark/channel name. Common patterns: creator names, channel brands, stylized text in corners or edges (e.g., "SIMPLY SLOW TRAVELER", "FOLLOW FOR MORE").
- Usernames and @handles
- Music lyrics, song titles, audio credits
- Platform UI elements (like, share, comment buttons)
- Decorative text that does not convey location or travel information

Only output text that provides LOCATION NAMES, DAY LABELS, or TRAVEL TIPS.

Return the extracted text organized chronologically (by frame order).
Deduplicate text that appears in multiple consecutive frames.
Format: plain text, one item per line. If a frame has a day label, start a new section with that label.`;

// Cap frames at 1920px on the long side. Prompts over 100K tokens cost 5x more, and the API
// rejects images over 3000px when a request has more than 20.
const FRAME_SCALE = "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease";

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
      '-vf', `fps=1/${intervalSeconds},${FRAME_SCALE}`,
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
    const imageContents: Anthropic.ImageBlockParam[] = [];

    for (const framePath of framePaths) {
      const imageBuffer = await fs.promises.readFile(framePath);
      const base64 = imageBuffer.toString('base64');
      imageContents.push({
        type: 'image',
        source: { type: 'base64', media_type: 'image/jpeg', data: base64 },
      });
    }

    console.log(`[Vision] Sending ${framePaths.length} frames to ${TEXT_MODEL}...`);

    const response = await getAnthropic().messages.create({
      model: TEXT_MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: VISION_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: `Extract all visible text overlay from these ${framePaths.length} video frames:` },
            ...imageContents,
          ],
        },
      ],
    });

    // The response can start with thinking blocks, so pick the text ones by type
    const rawText = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n')
      .trim();
    const { input_tokens, output_tokens } = response.usage;
    console.log(`[Vision] Response (${input_tokens} input tokens, ${output_tokens} output tokens, stop: ${response.stop_reason}):`);
    console.log(`[Vision] --- Raw Overlay Text Start ---`);
    console.log(rawText || '(empty)');
    console.log(`[Vision] --- Raw Overlay Text End ---`);

    // Post-processing: remove lines that appear 3+ times (likely watermarks the LLM failed to filter)
    const lines = rawText.split('\n');
    const freq = new Map<string, number>();
    for (const line of lines) {
      const key = line.trim().toUpperCase();
      if (key) freq.set(key, (freq.get(key) || 0) + 1);
    }
    const watermarks = new Set(
      [...freq.entries()].filter(([, n]) => n >= 3).map(([t]) => t)
    );
    if (watermarks.size > 0) {
      console.log(`[Vision] Detected ${watermarks.size} watermark pattern(s): ${[...watermarks].join(', ')}`);
    }
    const overlayText = lines
      .filter((l) => !watermarks.has(l.trim().toUpperCase()))
      .join('\n')
      .trim();

    return overlayText;
  } catch (error) {
    // API call failed — return empty string (graceful degradation)
    console.error(`[Vision] Vision API call failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return '';
  }
}
