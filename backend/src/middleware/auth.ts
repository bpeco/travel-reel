import { FastifyRequest, FastifyReply } from 'fastify';
import { createClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env';

// Augment FastifyRequest so all route handlers can access request.userId
declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

let _supabase: ReturnType<typeof createClient> | null = null;

function getSupabase() {
  if (!_supabase) {
    const env = getEnv();
    _supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

type VerifyToken = (token: string) => Promise<string | null>;

/**
 * Checks the token's signature and expiry here, with the project's public key.
 * Supabase falls back to asking its server when the token isn't signed with that key.
 */
const verifySignature: VerifyToken = async (token) => {
  const { data, error } = await getSupabase().auth.getClaims(token);
  if (error || data?.claims.role !== 'authenticated') return null;
  return data.claims.sub || null;
};

/** Asks Supabase, so signed-out sessions and deleted users are rejected right away. */
const verifySession: VerifyToken = async (token) => {
  const { data, error } = await getSupabase().auth.getUser(token);
  return error ? null : (data.user?.id ?? null);
};

async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
  verify: VerifyToken
): Promise<void> {
  const authHeader = request.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.status(401).send({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.slice(7);

  try {
    const userId = await verify(token);

    if (!userId) {
      return reply.status(401).send({ error: 'Invalid or expired token' });
    }

    // Attach JWT-derived userId to request for downstream handlers
    request.userId = userId;
  } catch {
    return reply.status(401).send({ error: 'Authentication failed' });
  }
}

export async function authMiddleware(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  return authenticate(request, reply, verifySignature);
}

/** For actions that can't be undone. Adds a round trip to the database region. */
export async function strictAuthMiddleware(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  return authenticate(request, reply, verifySession);
}

/** Reset client (for testing) */
export function resetAuthClient(): void {
  _supabase = null;
}
