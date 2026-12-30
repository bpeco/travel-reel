import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  // Audio transcription only
  OPENAI_API_KEY: z.string().min(1),
  // Classification, extraction and vision
  ANTHROPIC_API_KEY: z.string().min(1),
  GOOGLE_PLACES_API_KEY: z.string().min(1),
  DISABLE_REEL_LIMIT: z.coerce.boolean().default(false),
  // yt-dlp cookies for Instagram/TikTok auth (base64-encoded Netscape cookies file)
  YTDLP_COOKIES_BASE64: z.string().optional(),
  // Python Scout AI service URL
  SCOUT_API_URL: z.string().url(),
  // Set by Railway. Photo links point here
  RAILWAY_PUBLIC_DOMAIN: z.string().min(1).optional(),
  // Shared secret for internal service-to-service calls (Node -> Python). Also signs photo links
  INTERNAL_API_SECRET: z.string().min(1),
  // Apple Sign-In credentials (optional — only required when Apple OAuth is configured)
  APPLE_TEAM_ID: z.string().optional(),
  APPLE_CLIENT_ID: z.string().optional(),
  APPLE_KEY_ID: z.string().optional(),
  APPLE_PRIVATE_KEY: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | null = null;

export function getEnv(): Env {
  if (!_env) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const formatted = result.error.format();
      const missing = Object.entries(formatted)
        .filter(([key, val]) => key !== '_errors' && val)
        .map(([key]) => key);
      throw new Error(
        `Missing or invalid environment variables: ${missing.join(', ')}`
      );
    }
    _env = result.data;
  }
  return _env;
}

/** Reset cached env (for testing) */
export function resetEnv(): void {
  _env = null;
}
