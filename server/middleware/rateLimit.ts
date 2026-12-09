import type { MiddlewareHandler } from 'hono';

/**
 * Fixed-window rate limiter keyed by client IP.
 *
 * NOTE: the store is in-memory, so limits are per serverless instance. This is
 * a best-effort first line of defence; swap `hit()` for Upstash Redis
 * (`@upstash/ratelimit`) for globally consistent limits.
 */
const store = new Map<string, { count: number; resetAt: number }>();

function hit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    if (store.size > 5000) {
      for (const [k, v] of store) if (v.resetAt <= now) store.delete(k);
    }
    return { allowed: true, retryAfter: 0 };
  }
  entry.count += 1;
  return {
    allowed: entry.count <= limit,
    retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

export function clientIp(c: { req: { header: (n: string) => string | undefined } }): string {
  const fwd = c.req.header('x-forwarded-for');
  return (fwd?.split(',')[0] ?? c.req.header('x-real-ip') ?? 'unknown').trim();
}

export function rateLimit(opts: { name: string; limit: number; windowSeconds: number }): MiddlewareHandler {
  return async (c, next) => {
    const { allowed, retryAfter } = hit(`${opts.name}:${clientIp(c)}`, opts.limit, opts.windowSeconds * 1000);
    if (!allowed) {
      c.header('Retry-After', String(retryAfter));
      return c.json({ error: 'Too many requests. Please try again later.' }, 429);
    }
    await next();
  };
}
