import { RateLimiter } from '../../src/agent/rate-limiter';

describe('RateLimiter', () => {
  let limiter: RateLimiter;

  beforeEach(() => {
    limiter = new RateLimiter(1000, 3); // 3 requests per 1 second
  });

  it('should allow requests under the limit', () => {
    const r1 = limiter.check('user-1');
    const r2 = limiter.check('user-1');
    const r3 = limiter.check('user-1');
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);
  });

  it('should reject requests over the limit', () => {
    limiter.check('user-1');
    limiter.check('user-1');
    limiter.check('user-1');
    const r4 = limiter.check('user-1');
    expect(r4.allowed).toBe(false);
    expect(r4.retryAfterMs).toBeGreaterThan(0);
  });

  it('should track users independently', () => {
    limiter.check('user-1');
    limiter.check('user-1');
    limiter.check('user-1');
    const r1 = limiter.check('user-1');
    const r2 = limiter.check('user-2');
    expect(r1.allowed).toBe(false);
    expect(r2.allowed).toBe(true);
  });

  it('should allow requests after the window expires', async () => {
    const shortLimiter = new RateLimiter(100, 2); // 2 requests per 100ms
    shortLimiter.check('user-1');
    shortLimiter.check('user-1');
    expect(shortLimiter.check('user-1').allowed).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(shortLimiter.check('user-1').allowed).toBe(true);
  });

  it('should return retryAfterMs when rate limited', () => {
    limiter.check('user-1');
    limiter.check('user-1');
    limiter.check('user-1');
    const result = limiter.check('user-1');
    expect(result.allowed).toBe(false);
    expect(typeof result.retryAfterMs).toBe('number');
    expect(result.retryAfterMs!).toBeGreaterThan(0);
    expect(result.retryAfterMs!).toBeLessThanOrEqual(1000);
  });

  it('should reset a single user', () => {
    limiter.check('user-1');
    limiter.check('user-1');
    limiter.check('user-1');
    expect(limiter.check('user-1').allowed).toBe(false);

    limiter.reset('user-1');
    expect(limiter.check('user-1').allowed).toBe(true);
  });

  it('should reset all users', () => {
    limiter.check('user-1');
    limiter.check('user-1');
    limiter.check('user-1');
    limiter.check('user-2');
    limiter.check('user-2');
    limiter.check('user-2');

    limiter.resetAll();
    expect(limiter.check('user-1').allowed).toBe(true);
    expect(limiter.check('user-2').allowed).toBe(true);
  });

  it('should not return retryAfterMs when allowed', () => {
    const result = limiter.check('user-1');
    expect(result.allowed).toBe(true);
    expect(result.retryAfterMs).toBeUndefined();
  });
});
