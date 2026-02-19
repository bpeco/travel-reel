import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';

/**
 * Generate a signed JWT client secret for the Apple REST API.
 *
 * Apple requires a short-lived ES256-signed JWT instead of a static secret.
 * The JWT is valid for up to 6 months; we use 180 days to stay well within
 * Apple's limit while avoiding frequent regeneration.
 *
 * See: https://developer.apple.com/documentation/sign_in_with_apple/generate_and_validate_tokens
 */
function generateClientSecret(): string {
  const env = getEnv();

  const teamId = env.APPLE_TEAM_ID;
  const clientId = env.APPLE_CLIENT_ID;
  const keyId = env.APPLE_KEY_ID;
  const privateKey = env.APPLE_PRIVATE_KEY;

  if (!teamId || !clientId || !keyId || !privateKey) {
    throw new Error(
      'Apple credentials not configured. Set APPLE_TEAM_ID, APPLE_CLIENT_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY.'
    );
  }

  // Apple's private key is stored as a PEM string with literal \n sequences
  // in environment variables. We normalize them to actual newlines.
  const normalizedKey = privateKey.replace(/\\n/g, '\n');

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiresInSeconds = 180 * 24 * 60 * 60; // 180 days

  const payload = {
    iss: teamId,
    iat: nowSeconds,
    exp: nowSeconds + expiresInSeconds,
    aud: 'https://appleid.apple.com',
    sub: clientId,
  };

  return jwt.sign(payload, normalizedKey, {
    algorithm: 'ES256',
    keyid: keyId,
  });
}

interface AppleTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  id_token: string;
}

/**
 * Exchange an Apple authorization code for a refresh token.
 *
 * This is called immediately after Sign in with Apple succeeds on the client,
 * so we can store the refresh_token and use it later to revoke access when the
 * user deletes their account (Apple App Store guideline requirement).
 *
 * @param code - The one-time authorization_code from Sign in with Apple.
 * @returns The refresh_token for the user.
 */
export async function exchangeAuthorizationCode(code: string): Promise<string> {
  const env = getEnv();
  const clientId = env.APPLE_CLIENT_ID;

  if (!clientId) {
    throw new Error('APPLE_CLIENT_ID is not configured');
  }

  const clientSecret = generateClientSecret();

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `Apple token exchange failed (${response.status}): ${errorBody}`
    );
  }

  // Parse and validate the response structure at runtime
  const data = (await response.json()) as Partial<AppleTokenResponse>;

  if (!data.refresh_token) {
    throw new Error('Apple token response did not include a refresh_token');
  }

  return data.refresh_token;
}

/**
 * Revoke an Apple refresh token.
 *
 * Must be called when deleting an account to comply with App Store Review
 * Guideline 5.1.1(v). This is best-effort — callers must not block account
 * deletion on failure.
 *
 * @param refreshToken - The stored Apple refresh token for the user.
 */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const env = getEnv();
  const clientId = env.APPLE_CLIENT_ID;

  if (!clientId) {
    // Apple is not configured — nothing to revoke.
    return;
  }

  let clientSecret: string;
  try {
    clientSecret = generateClientSecret();
  } catch (error) {
    console.error('[Apple] Failed to generate client secret for revocation:', error);
    return;
  }

  const body = new URLSearchParams({
    token: refreshToken,
    token_type_hint: 'refresh_token',
    client_id: clientId,
    client_secret: clientSecret,
  });

  try {
    const response = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(
        `[Apple] Token revocation returned non-OK status ${response.status}: ${errorBody}`
      );
    } else {
      console.log('[Apple] Refresh token successfully revoked');
    }
  } catch (error) {
    // Network errors should not block account deletion
    console.error('[Apple] Token revocation request failed:', error);
  }
}
