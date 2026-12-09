// ---------------------------------------------------------------------------
// Security primitives: session signing, cookie serialization, token hashing.
// ---------------------------------------------------------------------------

import crypto from 'node:crypto';

// Read signing secret from environment; fall back to an ephemeral 256-bit key
// so local/preview instances never use a hardcoded literal secret.
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'fitplanner_sid';
export const CSRF_COOKIE_NAME = 'fitplanner_csrf';

export const BCRYPT_ROUNDS = 12;
export const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const REMEMBER_ME_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const RESET_TOKEN_TTL_MS =
  Math.max(5, Number(process.env.RESET_TOKEN_TTL_MINUTES) || 15) * 60 * 1000;

/** Determine whether the incoming request arrived over HTTPS (or production). */
export function isHttpsRequest(req) {
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https' || process.env.NODE_ENV === 'production');
}

/** Parse Cookie header into a key/value map without extra dependencies. */
export function parseCookies(req) {
  const header = req.headers.cookie;
  const cookies = {};
  if (!header) return cookies;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

/** SHA-256 hex digest for storing session / reset tokens safely at rest. */
export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

/** Sign an opaque session token using HMAC-SHA256. */
export function signSessionToken(rawToken) {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('base64url');
  return `${rawToken}.${sig}`;
}

/** Verify a signed session cookie value using constant-time comparison. */
export function verifySignedSessionToken(signedValue) {
  if (typeof signedValue !== 'string') return null;
  const dot = signedValue.indexOf('.');
  if (dot <= 0) return null;

  const rawToken = signedValue.slice(0, dot);
  const providedSig = signedValue.slice(dot + 1);
  if (!rawToken || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(rawToken)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;

  return rawToken;
}

function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [existing, cookieStr]);
  }
}

/** Emit the HTTP-only authenticated session cookie. */
export function setSessionCookie(req, res, signedToken, { rememberMe, maxAgeMs }) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signedToken)}`,
    'Path=/',
    'HttpOnly',
  ];

  if (rememberMe && maxAgeMs > 0) {
    parts.push(`Max-Age=${Math.floor(maxAgeMs / 1000)}`);
  }

  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  appendSetCookie(res, parts.join('; '));
}

/** Clear the authenticated session cookie. */
export function clearSessionCookie(req, res) {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  appendSetCookie(res, parts.join('; '));
}

/** Emit the double-submit CSRF cookie (readable by same-origin JS or paired with JSON). */
export function setCsrfCookie(req, res, csrfToken) {
  const parts = [`${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}`, 'Path=/'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  appendSetCookie(res, parts.join('; '));
}
