// ---------------------------------------------------------------------------
// Zero-IAM Firebase ID Token verification for FitPlanner backend.
//
// Verifies RS256 Firebase Authentication ID tokens against Google's official
// public X.509 certificates for project `ai-fitness-planner-abb9a`, requiring
// zero GCP service account keys or IAM permissions.
// ---------------------------------------------------------------------------

import crypto from 'node:crypto';

const DEFAULT_FIREBASE_PROJECT_ID = 'ai-fitness-planner-abb9a';
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = null;
let cachedCertsExpiresAt = 0;

function getExpectedProjectId() {
  return (process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
}

function decodeBase64UrlJson(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const raw = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(raw);
}

function base64UrlToBuffer(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function fetchFirebaseCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(CERTS_URL, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase verification certificates (${res.status}).`);
  }

  const certs = await res.json();
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;

  cachedCerts = certs;
  cachedCertsExpiresAt = now + ttlMs;
  return certs;
}

export class FirebaseAuthError extends Error {
  constructor(message, status = 401, code = 'InvalidFirebaseToken') {
    super(message);
    this.name = 'FirebaseAuthError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Cryptographically verify a Firebase Auth ID token and return verified identity claims.
 */
export async function verifyFirebaseIdToken(idToken) {
  if (typeof idToken !== 'string' || idToken.length < 40 || idToken.length > 8192) {
    throw new FirebaseAuthError('Invalid Firebase authentication token.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new FirebaseAuthError('Malformed Firebase authentication token.');
  }

  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(parts[0]);
    payload = decodeBase64UrlJson(parts[1]);
  } catch {
    throw new FirebaseAuthError('Malformed Firebase token payload.');
  }

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw new FirebaseAuthError('Unsupported Firebase token signing algorithm.');
  }

  let certs = await fetchFirebaseCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await fetchFirebaseCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new FirebaseAuthError('Unknown Firebase token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  const sigBuf = base64UrlToBuffer(parts[2]);

  if (!verifier.verify(pem, sigBuf)) {
    throw new FirebaseAuthError('Firebase token signature verification failed.');
  }

  const projectId = getExpectedProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewSec = 60;

  if (payload.aud !== projectId) {
    throw new FirebaseAuthError('Firebase token project mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new FirebaseAuthError('Firebase token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new FirebaseAuthError('Firebase token subject is invalid.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - clockSkewSec) {
    throw new FirebaseAuthError('Firebase session has expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + clockSkewSec) {
    throw new FirebaseAuthError('Firebase token issued-at timestamp is invalid.');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + clockSkewSec) {
    throw new FirebaseAuthError('Firebase authentication time is invalid.');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email || !payload.email_verified) {
    throw new FirebaseAuthError('Please use a verified email address to sign in.');
  }

  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const fallbackName = email.split('@')[0].slice(0, 60) || 'FitPlanner User';

  return {
    uid: payload.sub,
    email,
    fullName: (rawName || fallbackName).slice(0, 60),
    emailVerified: true,
    provider: payload.firebase?.sign_in_provider || 'firebase',
  };
}
