import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { getEnv } from '../config/env';

const execFileAsync = promisify(execFile);

export type SubtitleTier = 'manual' | 'auto' | 'none';

type YtdlpErrorType = 'invalid_url' | 'unavailable' | 'blocked' | 'too_large' | 'download_failed' | 'auth_required';

export type ContentType = 'video' | 'carousel';

// Internal types for Python script JSON output
interface PythonSuccess {
  status: 'success';
  subtitle_tier: SubtitleTier;
  subtitle_text: string | null;
  audio_path: string | null;
  description: string;
  title: string;
  content_type: ContentType;
}

interface PythonError {
  status: 'error';
  error: string;
  error_type: YtdlpErrorType;
}

type PythonResult = PythonSuccess | PythonError;

export interface DownloadResult {
  audioPath: string | null;
  subtitleTier: SubtitleTier;
  subtitleText: string | null;
  description: string;
  title: string;
  contentType: ContentType;
  cleanup: () => Promise<void>;
}

export class YtdlpError extends Error {
  public readonly errorType: YtdlpErrorType;

  constructor(message: string, errorType: YtdlpErrorType) {
    super(message);
    this.name = 'YtdlpError';
    this.errorType = errorType;
  }
}

// Cookie file path (initialized at startup if env var is set)
let cookieFilePath: string | null = null;

/**
 * Decode YTDLP_COOKIES_BASE64 env var and write to a temp file.
 * Called once at server startup.
 */
export function initCookieFile(): void {
  const env = getEnv();
  const base64 = env.YTDLP_COOKIES_BASE64;
  if (!base64) {
    console.log('[yt-dlp] No YTDLP_COOKIES_BASE64 set — cookies disabled');
    return;
  }

  try {
    const decoded = Buffer.from(base64, 'base64').toString('utf-8');
    const filePath = path.join(os.tmpdir(), 'ytdlp-cookies.txt');
    fs.writeFileSync(filePath, decoded, { mode: 0o600 });
    cookieFilePath = filePath;
    console.log(`[yt-dlp] Cookie file written to ${filePath} (${decoded.length} bytes)`);
  } catch (error) {
    console.error('[yt-dlp] Failed to decode/write cookie file:', error);
  }
}

/**
 * Resolve the path to download_audio.py.
 * Works in both dev (src/services/) and prod (dist/services/) contexts.
 */
function getScriptPath(): string {
  // Dev: __dirname is src/services/ → ../scripts/download_audio.py
  const devPath = path.resolve(__dirname, '..', 'scripts', 'download_audio.py');
  if (fs.existsSync(devPath)) {
    return devPath;
  }

  // Prod: __dirname is dist/services/ → ../../src/scripts/download_audio.py
  const prodPath = path.resolve(__dirname, '..', '..', 'src', 'scripts', 'download_audio.py');
  if (fs.existsSync(prodPath)) {
    return prodPath;
  }

  throw new Error(
    `download_audio.py not found. Checked:\n  ${devPath}\n  ${prodPath}`
  );
}

export async function checkYtdlpInstalled(): Promise<boolean> {
  try {
    await execFileAsync('python3', [
      '-c',
      'import yt_dlp; print(yt_dlp.version.__version__)',
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function downloadAudio(url: string): Promise<DownloadResult> {
  const tmpDir = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), 'travel-reel-')
  );

  try {
    const scriptPath = getScriptPath();

    const args = [scriptPath, url, tmpDir];
    if (cookieFilePath) {
      args.push(cookieFilePath);
    }

    const { stdout } = await execFileAsync(
      'python3',
      args,
      { timeout: 120_000 }
    );

    const result: PythonResult = JSON.parse(stdout.trim());

    if (result.status === 'error') {
      throw new YtdlpError(result.error, result.error_type);
    }

    return {
      audioPath: result.audio_path,
      subtitleTier: result.subtitle_tier,
      subtitleText: result.subtitle_text,
      description: result.description || '',
      title: result.title || '',
      contentType: result.content_type || 'video',
      cleanup: async () => {
        try {
          await fs.promises.rm(tmpDir, { recursive: true, force: true });
        } catch {
          // Ignore cleanup errors
        }
      },
    };
  } catch (error) {
    // Clean up on error
    try {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    // Re-throw YtdlpError as-is (preserve error type)
    if (error instanceof YtdlpError) {
      throw error;
    }

    // If the process crashed, try to parse structured JSON from stdout
    const execError = error as { stdout?: string; stderr?: string };
    if (execError.stdout) {
      try {
        const result: PythonResult = JSON.parse(execError.stdout.trim());
        if (result.status === 'error') {
          throw new YtdlpError(result.error, result.error_type);
        }
      } catch (parseError) {
        // stdout wasn't valid JSON, fall through
        if (parseError instanceof YtdlpError) {
          throw parseError;
        }
      }
    }

    throw new Error(
      `Failed to download video: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

export async function downloadVideo(url: string): Promise<{ videoPath: string; cleanup: () => Promise<void> }> {
  const tmpDir = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), 'travel-reel-video-')
  );

  try {
    const scriptPath = getScriptPath();

    // Values go as arguments: the URL comes from the user and must never be part of the code
    const pyCode = `
import sys
script_dir, url, output_dir, cookie_file = sys.argv[1:5]
sys.path.insert(0, script_dir)
from download_audio import download_video
print(download_video(url, output_dir, cookie_file or None) or '')
`.trim();

    const { stdout } = await execFileAsync(
      'python3',
      ['-c', pyCode, path.dirname(scriptPath), url, tmpDir, cookieFilePath ?? ''],
      { timeout: 180_000 }
    );

    const videoPath = stdout.trim();
    if (!videoPath) {
      throw new Error('Failed to download video file');
    }

    return {
      videoPath,
      cleanup: async () => {
        try {
          await fs.promises.rm(tmpDir, { recursive: true, force: true });
        } catch {
          // Ignore cleanup errors
        }
      },
    };
  } catch (error) {
    try {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    throw new Error(
      `Failed to download video: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}
