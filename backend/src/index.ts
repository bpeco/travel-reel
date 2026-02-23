import 'dotenv/config';
import { buildApp } from './app';
import { getEnv } from './config/env';
import { checkYtdlpInstalled, initCookieFile } from './services/ytdlp.service';

async function main(): Promise<void> {
  // Validate environment
  const env = getEnv();

  // Check yt-dlp is available
  const ytdlpAvailable = await checkYtdlpInstalled();
  if (!ytdlpAvailable) {
    console.error(
      'yt-dlp Python library is not available. Install it with: pip install yt-dlp'
    );
    process.exit(1);
  }

  // Initialize yt-dlp cookie file (if configured)
  initCookieFile();

  // Build and start server
  const app = await buildApp();

  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });
    console.log(`Server running on port ${env.PORT}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

main();
