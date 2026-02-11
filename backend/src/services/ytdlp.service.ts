import { execFile } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const execFileAsync = promisify(execFile);

export type SubtitleTier = 'manual' | 'auto' | 'none';

// Internal types for Python script JSON output
interface PythonSuccess {
  status: 'success';
  subtitle_tier: SubtitleTier;
  subtitle_text: string | null;
  audio_path: string | null;
}

interface PythonError {
  status: 'error';
  error: string;
  error_type: 'invalid_url' | 'unavailable' | 'blocked' | 'too_large' | 'download_failed';
}

type PythonResult = PythonSuccess | PythonError;

export interface DownloadResult {
  audioPath: string | null;
  subtitleTier: SubtitleTier;
  subtitleText: string | null;
  cleanup: () => Promise<void>;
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

    const { stdout } = await execFileAsync(
      'python3',
      [scriptPath, url, tmpDir],
      { timeout: 120_000 }
    );

    const result: PythonResult = JSON.parse(stdout.trim());

    if (result.status === 'error') {
      throw new Error(result.error);
    }

    return {
      audioPath: result.audio_path,
      subtitleTier: result.subtitle_tier,
      subtitleText: result.subtitle_text,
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

    // If the process crashed, try to parse structured JSON from stdout
    const execError = error as { stdout?: string; stderr?: string };
    if (execError.stdout) {
      try {
        const result: PythonResult = JSON.parse(execError.stdout.trim());
        if (result.status === 'error') {
          throw new Error(result.error);
        }
      } catch (parseError) {
        // stdout wasn't valid JSON, fall through
        if (parseError instanceof Error && !parseError.message.includes('JSON')) {
          throw parseError;
        }
      }
    }

    throw new Error(
      `Failed to download video: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}
