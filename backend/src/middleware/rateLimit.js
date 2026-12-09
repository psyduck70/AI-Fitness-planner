// ---------------------------------------------------------------------------
// Sliding-window rate limiter for authentication & password reset endpoints.
// ---------------------------------------------------------------------------

/**
 * Create an Express rate-limiting middleware without external dependencies.
 * @param {{ windowMs: number, max: number, keyFn?: (req: any) => string, message?: string }} options
 */
export function createRateLimiter({
  windowMs,
  max,
  keyFn = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
  message = 'Too many attempts. Please wait a few minutes and try again.',
}) {
  const hits = new Map();

  // Periodically prune expired entries to prevent unbounded memory growth.
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, fresh);
      }
    }
  }, Math.max(windowMs, 60_000));
  cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = String(keyFn(req));
    const windowStart = now - windowMs;
    const recent = (hits.get(key) || []).filter((ts) => ts > windowStart);

    if (recent.length >= max) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'RateLimited',
        message,
        retryAfterSeconds: retryAfterSec,
      });
    }

    recent.push(now);
    hits.set(key, recent);
    return next();
  };
}

export const authLoginLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,
  keyFn: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `login:${req.ip || 'unknown'}:${email}`;
  },
  message: 'Too many sign-in attempts. Please wait 15 minutes before trying again.',
});

export const authSignupLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.SIGNUP_RATE_LIMIT_MAX) || 10,
  keyFn: (req) => `signup:${req.ip || 'unknown'}`,
  message: 'Too many registration attempts from this network. Please try again shortly.',
});

export const authResetLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.RESET_RATE_LIMIT_MAX) || 8,
  keyFn: (req) => `reset:${req.ip || 'unknown'}`,
  message: 'Too many password reset requests. Please try again in 15 minutes.',
});

export const chatLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.CHAT_RATE_LIMIT_MAX) || 25,
  keyFn: (req) => `chat:${req.user?.id || req.ip || 'unknown'}`,
  message: 'You have sent several assistant messages recently. Please wait a few minutes before sending more.',
});
