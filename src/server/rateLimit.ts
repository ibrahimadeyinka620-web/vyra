export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check: (key: string, now?: number) => RateLimitResult;
}

/**
 * Lightweight in-memory sliding-window rate limiter (no external dependency).
 * Protects open AI & virtual try-on proxy routes from accidental rapid bursts.
 */
export function createRateLimiter(maxRequests: number, windowMs: number): RateLimiter {
  const buckets = new Map<string, number[]>();
  let calls = 0;

  function prune(now: number) {
    const cutoff = now - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }

  return {
    check(key: string, now = Date.now()): RateLimitResult {
      calls += 1;
      if (calls % 200 === 0) {
        prune(now);
      }

      const safeKey = key || 'unknown';
      const cutoff = now - windowMs;
      const existing = (buckets.get(safeKey) ?? []).filter((ts) => ts > cutoff);

      if (existing.length >= maxRequests) {
        const oldest = existing[0] ?? now;
        const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
        buckets.set(safeKey, existing);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      existing.push(now);
      buckets.set(safeKey, existing);
      return {
        allowed: true,
        retryAfterSeconds: 0,
      };
    },
  };
}
