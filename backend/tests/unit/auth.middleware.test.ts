import '../setup';
import { FastifyReply, FastifyRequest } from 'fastify';
import type { webcrypto } from 'crypto';

const { authMiddleware, strictAuthMiddleware, resetAuthClient } =
  jest.requireActual<typeof import('../../src/middleware/auth')>('../../src/middleware/auth');

const USER = '660e8400-e29b-41d4-a716-446655440000';
const { subtle } = globalThis.crypto;
const b64 = (value: string | ArrayBuffer) =>
  Buffer.from(value as string).toString('base64url');
const newKey = () => subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);

let projectKey: webcrypto.CryptoKeyPair;
let requests: string[];
let sessionIsAlive: boolean;

async function sign(claims: object, key = projectKey, header: object = { alg: 'ES256', kid: 'k1', typ: 'JWT' }) {
  const content = `${b64(JSON.stringify(header))}.${b64(JSON.stringify(claims))}`;
  const signature = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, Buffer.from(content));
  return `${content}.${b64(signature)}`;
}

const claims = (extra: object = {}) => ({
  sub: USER,
  role: 'authenticated',
  aud: 'authenticated',
  exp: Math.floor(Date.now() / 1000) + 3600,
  ...extra,
});

async function run(middleware: typeof authMiddleware, token?: string) {
  const request = { headers: token ? { authorization: `Bearer ${token}` } : {} } as FastifyRequest;
  const reply = { status: jest.fn().mockReturnThis(), send: jest.fn().mockReturnThis() };
  await middleware(request, reply as unknown as FastifyReply);
  return { userId: request.userId, status: reply.status.mock.calls[0]?.[0] };
}

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeAll(async () => {
  projectKey = await newKey();
});

beforeEach(async () => {
  resetAuthClient();
  requests = [];
  sessionIsAlive = true;
  const publicKey = { ...(await subtle.exportKey('jwk', projectKey.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const { pathname } = new URL(String(input));
    requests.push(pathname);
    if (pathname.endsWith('/jwks.json')) return json({ keys: [publicKey] });
    return sessionIsAlive ? json({ id: USER }) : json({ code: 403, msg: 'session not found' }, 403);
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('authMiddleware', () => {
  it('accepts a valid token without asking Supabase about each request', async () => {
    const token = await sign(claims());
    expect(await run(authMiddleware, token)).toEqual({ userId: USER, status: undefined });
    expect(await run(authMiddleware, token)).toEqual({ userId: USER, status: undefined });
    expect(requests).toEqual(['/auth/v1/.well-known/jwks.json']);
  });

  it('rejects a token whose user was changed', async () => {
    const [header, , signature] = (await sign(claims())).split('.');
    const forged = `${header}.${b64(JSON.stringify(claims({ sub: 'another-user' })))}.${signature}`;
    expect(await run(authMiddleware, forged)).toEqual({ userId: undefined, status: 401 });
  });

  it('rejects a token signed with another key', async () => {
    expect(await run(authMiddleware, await sign(claims(), await newKey()))).toEqual({ userId: undefined, status: 401 });
  });

  it.each([
    ['expired', { exp: Math.floor(Date.now() / 1000) - 10 }],
    ['without a user', { sub: undefined }],
    ['with another role', { role: 'anon' }],
  ])('rejects a token %s', async (_name, extra) => {
    expect(await run(authMiddleware, await sign(claims(extra)))).toEqual({ userId: undefined, status: 401 });
  });

  it.each(['none', 'HS256'])('asks Supabase about a token that says it uses %s', async (alg) => {
    sessionIsAlive = false;
    const token = await sign(claims(), projectKey, { alg, typ: 'JWT' });
    expect(await run(authMiddleware, token)).toEqual({ userId: undefined, status: 401 });
    expect(requests).toEqual(['/auth/v1/user']);
  });

  it('rejects a missing or broken token', async () => {
    expect((await run(authMiddleware)).status).toBe(401);
    expect((await run(authMiddleware, 'not-a-token')).status).toBe(401);
  });
});

describe('strictAuthMiddleware', () => {
  it('accepts a live session', async () => {
    expect(await run(strictAuthMiddleware, await sign(claims()))).toEqual({ userId: USER, status: undefined });
    expect(requests).toEqual(['/auth/v1/user']);
  });

  it('rejects a closed session even if its token has not expired', async () => {
    sessionIsAlive = false;
    expect(await run(strictAuthMiddleware, await sign(claims()))).toEqual({ userId: undefined, status: 401 });
  });
});
