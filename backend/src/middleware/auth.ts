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

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.status(401).send({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.slice(7);

  try {
    const { data, error } = await getSupabase().auth.getUser(token);

    if (error || !data.user) {
      return reply.status(401).send({ error: 'Invalid or expired token' });
    }

    // Attach JWT-derived userId to request for downstream handlers
    request.userId = data.user.id;
  } catch {
    return reply.status(401).send({ error: 'Authentication failed' });
  }
}

/** Reset client (for testing) */
export function resetAuthClient(): void {
  _supabase = null;
}
