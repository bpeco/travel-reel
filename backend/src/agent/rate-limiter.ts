/**
 * In-memory sliding-window rate limiter. Zero dependencies.
 * Each instance tracks per-user request timestamps and rejects
 * when the count in the window exceeds the configured max.
 */

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs?: number;
}

export class RateLimiter {
  private windowMs: number;
  private maxRequests: number;
  /** userId -> sorted array of request timestamps */
  private windows: Map<string, number[]> = new Map();

  constructor(windowMs: number, maxRequests: number) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  /**
   * Check whether the user is allowed to make a request.
   * If allowed, records the timestamp automatically.
   */
  check(userId: string): RateLimitResult {
    const now = Date.now();
    const cutoff = now - this.windowMs;

    let timestamps = this.windows.get(userId);
    if (!timestamps) {
      timestamps = [];
      this.windows.set(userId, timestamps);
    }

    // Prune expired entries
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }

    if (timestamps.length >= this.maxRequests) {
      // Oldest surviving timestamp determines when the window slides enough
      const retryAfterMs = timestamps[0] + this.windowMs - now;
      return { allowed: false, retryAfterMs: Math.max(retryAfterMs, 1) };
    }

    timestamps.push(now);
    return { allowed: true };
  }

  /** Reset a single user's window (useful for testing). */
  reset(userId: string): void {
    this.windows.delete(userId);
  }

  /** Reset all windows. */
  resetAll(): void {
    this.windows.clear();
  }
}

// ---------------------------------------------------------------------------
// Pre-configured instances
// ---------------------------------------------------------------------------

/** 20 messages per minute per user */
export const chatRateLimiter = new RateLimiter(60_000, 20);

/** 10 Google Places searches per minute per user ($0.034 each) */
export const searchPlacesRateLimiter = new RateLimiter(60_000, 10);

/** 15 add/remove mutations per minute per user */
export const mutationRateLimiter = new RateLimiter(60_000, 15);
