import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { authMiddleware } from '../middleware/auth';
import { getEnv } from '../config/env';
import {
  exchangeAuthorizationCode,
  revokeRefreshToken,
} from '../services/apple.service';

// ── Zod schemas ──────────────────────────────────────────────────────────────

const AppleTokenBodySchema = z.object({
  authorizationCode: z.string().min(1, 'authorizationCode is required'),
});

// ── Internal types for Supabase query results ────────────────────────────────

interface ProfileRow {
  apple_refresh_token: string | null;
}

interface TripRow {
  id: string;
  cover_image: string | null;
}

// ── Supabase admin client (singleton) ────────────────────────────────────────

let _supabaseAdmin: ReturnType<typeof createClient> | null = null;

function getSupabaseAdmin(): ReturnType<typeof createClient> {
  if (!_supabaseAdmin) {
    const env = getEnv();
    _supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabaseAdmin;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract the storage object path from a full Supabase public URL.
 *
 * Example input:
 *   https://<project>.supabase.co/storage/v1/object/public/trip-covers/userId/image.jpg
 * Example output:
 *   userId/image.jpg
 *
 * Returns null if the URL does not match the expected pattern.
 */
function extractStoragePath(coverImageUrl: string, bucketName: string): string | null {
  try {
    const url = new URL(coverImageUrl);
    // Path format: /storage/v1/object/public/<bucket>/<file-path>
    const prefix = `/storage/v1/object/public/${bucketName}/`;
    if (!url.pathname.startsWith(prefix)) {
      return null;
    }
    return url.pathname.slice(prefix.length);
  } catch {
    // Not a valid URL
    return null;
  }
}

// ── Route plugin ─────────────────────────────────────────────────────────────

export async function accountRoute(app: FastifyInstance): Promise<void> {

  /**
   * POST /auth/apple-token
   *
   * Called immediately after a successful Sign in with Apple on the client.
   * Exchanges the one-time authorization code for an Apple refresh token and
   * persists it to profiles.apple_refresh_token so we can revoke it on
   * account deletion (App Store Review Guideline 5.1.1(v)).
   *
   * This is fire-and-forget from the client's perspective: if the exchange
   * fails we log the error but still return 200 so sign-in is not blocked.
   */
  app.post(
    '/auth/apple-token',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const userId = (request as any).userId as string;

      const parseResult = AppleTokenBodySchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          error: 'Validation failed',
          details: parseResult.error.flatten().fieldErrors,
        });
      }

      const { authorizationCode } = parseResult.data;

      try {
        const refreshToken = await exchangeAuthorizationCode(authorizationCode);

        // Cast to any: the Supabase client is not typed against our schema,
        // so column references would otherwise resolve to `never`.
        const { error } = await (getSupabaseAdmin() as any)
          .from('profiles')
          .update({ apple_refresh_token: refreshToken })
          .eq('id', userId);

        if (error) {
          app.log.error(
            { error, userId },
            'Failed to store Apple refresh token in profiles'
          );
          // Still return success — the sign-in already worked; token storage
          // is a best-effort enhancement for future account deletion.
        }
      } catch (error) {
        // Exchange failure must not block the user's sign-in flow.
        app.log.error(
          { error, userId },
          'Apple authorization code exchange failed'
        );
      }

      return reply.send({ success: true });
    }
  );

  /**
   * DELETE /account
   *
   * Permanently deletes the authenticated user's account.
   *
   * Steps:
   * 1. Revoke Apple refresh token if present (best-effort, App Store requirement).
   * 2. Delete all trip cover images from storage.
   * 3. Delete the Supabase auth user (cascades all public schema rows via FK).
   */
  app.delete(
    '/account',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const userId = (request as any).userId as string;

      try {
        const supabaseAdmin = getSupabaseAdmin();

        // ── Step 1: Revoke Apple refresh token ────────────────────────────────
        // Cast to any: Supabase client is untyped against our schema.
        const { data: profileRaw, error: profileError } = await (supabaseAdmin as any)
          .from('profiles')
          .select('apple_refresh_token')
          .eq('id', userId)
          .maybeSingle();

        if (profileError) {
          app.log.error(
            { error: profileError, userId },
            'Failed to fetch profile for account deletion'
          );
          // Non-fatal — continue with deletion
        }

        const profile = profileRaw as ProfileRow | null;

        if (profile?.apple_refresh_token) {
          // Best-effort: failure must not block account deletion
          await revokeRefreshToken(profile.apple_refresh_token);
        }

        // ── Step 2: Delete trip cover images from storage ─────────────────────
        // Cast to any: Supabase client is untyped against our schema.
        const { data: tripsRaw, error: tripsError } = await (supabaseAdmin as any)
          .from('trips')
          .select('id, cover_image')
          .eq('user_id', userId)
          .is('deleted_at', null);

        if (tripsError) {
          app.log.error(
            { error: tripsError, userId },
            'Failed to list trips for cover image cleanup'
          );
          // Non-fatal — continue with deletion
        }

        const trips = (tripsRaw as TripRow[] | null) ?? [];

        if (trips.length > 0) {
          const pathsToDelete: string[] = [];

          for (const trip of trips) {
            if (trip.cover_image) {
              const storagePath = extractStoragePath(trip.cover_image, 'trip-covers');
              if (storagePath) {
                pathsToDelete.push(storagePath);
              } else {
                app.log.warn(
                  { tripId: trip.id, coverImage: trip.cover_image },
                  'Could not extract storage path from cover_image URL'
                );
              }
            }
          }

          if (pathsToDelete.length > 0) {
            const { error: storageError } = await supabaseAdmin.storage
              .from('trip-covers')
              .remove(pathsToDelete);

            if (storageError) {
              // Non-fatal — stale files in storage are acceptable; the auth
              // user and all DB rows are what matter for GDPR/App Store compliance.
              app.log.error(
                { error: storageError, userId, paths: pathsToDelete },
                'Failed to delete some trip cover images from storage'
              );
            }
          }
        }

        // ── Step 3: Delete the auth user (cascades all public schema rows) ────
        const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);

        if (deleteError) {
          app.log.error(
            { error: deleteError, userId },
            'Failed to delete Supabase auth user'
          );
          return reply.status(500).send({
            error: 'Failed to delete account. Please try again.',
          });
        }

        app.log.info({ userId }, 'Account permanently deleted');
        return reply.send({ success: true });

      } catch (error) {
        app.log.error({ error, userId }, 'Unexpected error during account deletion');
        return reply.status(500).send({
          error: 'An unexpected error occurred. Please try again.',
        });
      }
    }
  );
}
