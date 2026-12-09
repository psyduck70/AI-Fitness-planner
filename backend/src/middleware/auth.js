// ---------------------------------------------------------------------------
// Authentication middleware verifying signed HTTP-only session cookies.
// ---------------------------------------------------------------------------

import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  hashToken,
  parseCookies,
  verifySignedSessionToken,
} from '../config/security.js';
import { findValidSession } from '../services/userStore.js';

export async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const signedCookie = cookies[SESSION_COOKIE_NAME];
    if (!signedCookie) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required. Please sign in.',
      });
    }

    const rawToken = verifySignedSessionToken(signedCookie);
    if (!rawToken) {
      clearSessionCookie(req, res);
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Your session is invalid or expired. Please sign in again.',
      });
    }

    const tokenHash = hashToken(rawToken);
    const found = await findValidSession(tokenHash);
    if (!found) {
      clearSessionCookie(req, res);
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Your session has expired. Please sign in again.',
      });
    }

    req.user = found.user;
    req.sessionTokenHash = tokenHash;
    return next();
  } catch (err) {
    return next(err);
  }
}
