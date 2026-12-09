// ---------------------------------------------------------------------------
// CSRF protection middleware.
//
// Enforces same-origin validation on Origin/Referer headers plus double-submit
// CSRF token verification (cookie + X-CSRF-Token header).
// ---------------------------------------------------------------------------

import crypto from 'node:crypto';
import { CSRF_COOKIE_NAME, parseCookies, setCsrfCookie } from '../config/security.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function getRequestHost(req) {
  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0].trim();
  return (forwardedHost || req.get('host') || '').toLowerCase();
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Ensure the client holds a CSRF cookie and return its token value. */
export function ensureCsrfToken(req, res) {
  const cookies = parseCookies(req);
  const existing = cookies[CSRF_COOKIE_NAME];
  if (existing && /^[a-f0-9]{48}$/i.test(existing)) {
    return existing;
  }
  const fresh = crypto.randomBytes(24).toString('hex');
  setCsrfCookie(req, res, fresh);
  return fresh;
}

/**
 * Verify Origin/Referer host matches the server host and validate the
 * double-submit CSRF token on state-changing requests.
 */
export function requireCsrf({ allowCustomHeaderWithoutCookie = false } = {}) {
  return function csrfMiddleware(req, res, next) {
    if (SAFE_METHODS.has(req.method)) return next();

    const expectedHost = getRequestHost(req);
    const origin = req.get('origin');
    if (origin) {
      try {
        const originHost = new URL(origin).host.toLowerCase();
        if (!expectedHost || originHost !== expectedHost) {
          return res.status(419).json({
            error: 'ForbiddenOrigin',
            message: 'Cross-origin state-changing request blocked.',
          });
        }
      } catch {
        return res.status(419).json({
          error: 'ForbiddenOrigin',
          message: 'Invalid Origin header.',
        });
      }
    } else {
      const referer = req.get('referer');
      if (referer) {
        try {
          const refererHost = new URL(referer).host.toLowerCase();
          if (!expectedHost || refererHost !== expectedHost) {
            return res.status(419).json({
              error: 'ForbiddenOrigin',
              message: 'Cross-origin referer blocked.',
            });
          }
        } catch {
          return res.status(419).json({
            error: 'ForbiddenOrigin',
            message: 'Invalid Referer header.',
          });
        }
      }
    }

    const cookies = parseCookies(req);
    const cookieToken = cookies[CSRF_COOKIE_NAME];
    const headerToken = req.get('x-csrf-token');

    if (cookieToken && headerToken && timingSafeEqualStr(cookieToken, headerToken)) {
      return next();
    }

    // For initial pre-session auth endpoints (signup/login/forgot/reset) when a
    // client hasn't fetched /api/auth/csrf yet, still require a custom header
    // that HTML forms cannot forge cross-site.
    if (allowCustomHeaderWithoutCookie && req.get('x-requested-with') === 'XMLHttpRequest') {
      return next();
    }

    return res.status(419).json({
      error: 'InvalidCsrfToken',
      message: 'Security verification failed. Please refresh the page and try again.',
    });
  };
}
