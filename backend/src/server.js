// ---------------------------------------------------------------------------
// Personal Fitness Planner — REST API & SPA server.
// ---------------------------------------------------------------------------

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import {
  BCRYPT_ROUNDS,
  DEFAULT_SESSION_TTL_MS,
  REMEMBER_ME_TTL_MS,
  RESET_TOKEN_TTL_MS,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  hashToken,
  parseCookies,
  setSessionCookie,
  signSessionToken,
  verifySignedSessionToken,
} from './config/security.js';
import { requireAuth } from './middleware/auth.js';
import { ensureCsrfToken, requireCsrf } from './middleware/csrf.js';
import {
  authLoginLimiter,
  authResetLimiter,
  authSignupLimiter,
  chatLimiter,
} from './middleware/rateLimit.js';
import {
  USERS_FILE,
  consumePasswordReset,
  createAccount,
  createPasswordReset,
  createSession,
  deleteSession,
  findOrCreateFirebaseAccount,
  findUserByEmail,
  getFitnessData,
  listUsersForAccount,
  saveFitnessData,
  saveOnboardingForUser,
  sanitizeUser,
} from './services/userStore.js';
import {
  FirebaseAuthError,
  verifyFirebaseIdToken,
} from './services/firebaseAuth.js';
import {
  AiServiceError,
  generatePersonalizedPlanWithAI,
} from './services/aiPlanner.js';
import { runFitnessChatbotTurn } from './services/chatbotService.js';
import { findExercisesWithAI } from './services/exerciseFinder.js';
import {
  normalizeEmail,
  validateChatMessageInput,
  validateExerciseFinderInput,
  validateFitnessPayload,
  validateLoginInput,
  validateOnboardingSubmission,
  validatePasswordStrength,
  validateSignupInput,
} from './utils/validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, '../../frontend/dist');
const PORT = Number(process.env.PORT) || 3000;

// Pre-computed dummy bcrypt hash so unknown emails spend the same time as real ones.
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('FitPlanner-Dummy-Constant-Time-Check!1', BCRYPT_ROUNDS);

const app = express();
app.set('trust proxy', 1);

// Baseline security headers (avoid X-Frame-Options so preview iframe works cleanly).
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Strict same-host CORS with credentials (never wildcard * on authenticated routes).
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      return callback(null, false);
    },
  }),
);

// Dynamic same-host CORS header when Origin matches the request host (e.g. reverse proxy).
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const reqHost = (req.get('x-forwarded-host')?.split(',')[0].trim() || req.get('host') || '').toLowerCase();
      if (originHost && reqHost && originHost === reqHost) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Vary', 'Origin');
      }
    } catch {
      // Ignore malformed Origin header; CSRF middleware rejects unsafe methods.
    }
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(express.json({ limit: '1mb' }));

/** Wrap async handlers so rejected promises reach the error middleware. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

async function issueAuthenticatedSession(req, res, userId, rememberMe) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const ttlMs = rememberMe ? REMEMBER_ME_TTL_MS : DEFAULT_SESSION_TTL_MS;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  await createSession({
    tokenHash,
    userId,
    rememberMe,
    expiresAt,
  });

  const signed = signSessionToken(rawToken);
  setSessionCookie(req, res, signed, { rememberMe, maxAgeMs: ttlMs });
  return ensureCsrfToken(req, res);
}

// ---------------------------------------------------------------------------
// Health & CSRF bootstrap
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'fitness-planner-backend' });
});

app.get('/api/auth/csrf', (req, res) => {
  const csrfToken = ensureCsrfToken(req, res);
  res.json({ csrfToken });
});

// ---------------------------------------------------------------------------
// Authentication endpoints
// ---------------------------------------------------------------------------

app.post(
  '/api/auth/signup',
  authSignupLimiter,
  requireCsrf({ allowCustomHeaderWithoutCookie: true }),
  asyncHandler(async (req, res) => {
    const { errors, clean } = validateSignupInput(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'ValidationError',
        message: errors[0],
        details: errors,
      });
    }

    const passwordHash = await bcrypt.hash(clean.password, BCRYPT_ROUNDS);

    let user;
    try {
      user = await createAccount({
        fullName: clean.fullName,
        email: clean.email,
        passwordHash,
      });
    } catch (err) {
      if (err?.code === 'DUPLICATE_EMAIL') {
        return res.status(409).json({
          error: 'DuplicateAccount',
          message: 'An account with this email address already exists.',
        });
      }
      throw err;
    }

    const csrfToken = await issueAuthenticatedSession(req, res, user.id, false);
    return res.status(201).json({
      message: 'Account created successfully.',
      user,
      csrfToken,
    });
  }),
);

app.post(
  '/api/auth/login',
  authLoginLimiter,
  requireCsrf({ allowCustomHeaderWithoutCookie: true }),
  asyncHandler(async (req, res) => {
    const { errors, clean } = validateLoginInput(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'ValidationError',
        message: errors[0],
        details: errors,
      });
    }

    const userRow = await findUserByEmail(clean.email);
    const hashToCompare = userRow ? userRow.password_hash : DUMMY_BCRYPT_HASH;
    const passwordMatches = await bcrypt.compare(clean.password, hashToCompare);

    if (!userRow || !passwordMatches) {
      return res.status(401).json({
        error: 'InvalidCredentials',
        message: 'Invalid email address or password.',
      });
    }

    const csrfToken = await issueAuthenticatedSession(req, res, userRow.id, clean.rememberMe);
    return res.json({
      message: 'Signed in successfully.',
      user: sanitizeUser(userRow),
      csrfToken,
    });
  }),
);

app.post(
  '/api/auth/firebase',
  authLoginLimiter,
  requireCsrf({ allowCustomHeaderWithoutCookie: true }),
  asyncHandler(async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const rememberMe = Boolean(req.body?.rememberMe);
    if (!idToken) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Firebase ID token is required.',
      });
    }

    const identity = await verifyFirebaseIdToken(idToken);
    const user = await findOrCreateFirebaseAccount({
      firebaseUid: identity.uid,
      email: identity.email,
      fullName: identity.fullName,
    });

    const csrfToken = await issueAuthenticatedSession(req, res, user.id, rememberMe);
    return res.json({
      message: 'Signed in with Google successfully.',
      user,
      csrfToken,
    });
  }),
);

app.post(
  '/api/auth/logout',
  requireCsrf({ allowCustomHeaderWithoutCookie: true }),
  asyncHandler(async (req, res) => {
    const cookies = parseCookies(req);
    const signedCookie = cookies[SESSION_COOKIE_NAME];
    if (signedCookie) {
      const rawToken = verifySignedSessionToken(signedCookie);
      if (rawToken) {
        await deleteSession(hashToken(rawToken));
      }
    }
    clearSessionCookie(req, res);
    res.json({ message: 'Signed out successfully.' });
  }),
);

app.get(
  '/api/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const csrfToken = ensureCsrfToken(req, res);
    res.json({ user: req.user, csrfToken });
  }),
);

app.post(
  '/api/auth/forgot-password',
  authResetLimiter,
  requireCsrf({ allowCustomHeaderWithoutCookie: true }),
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Please enter a valid email address.',
      });
    }

    const userRow = await findUserByEmail(email);
    if (userRow) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();
      await createPasswordReset({
        tokenHash,
        userId: userRow.id,
        expiresAt,
      });

      const baseUrl =
        process.env.APP_URL ||
        `${req.get('x-forwarded-proto')?.split(',')[0].trim() || req.protocol}://${req.get('x-forwarded-host')?.split(',')[0].trim() || req.get('host')}`;
      const resetUrl = `${baseUrl.replace(/\/$/, '')}/reset-password?token=${rawToken}`;
      // Log reset link on the server console (replace with SMTP/email provider in production).
      console.info(`[auth] Password reset requested for ${userRow.id}. Reset URL: ${resetUrl}`);
    }

    // Always return the same generic response to prevent account enumeration.
    return res.json({
      message:
        'If an account exists for that email address, a time-limited password reset link has been generated.',
    });
  }),
);

app.post(
  '/api/auth/reset-password',
  authResetLimiter,
  requireCsrf({ allowCustomHeaderWithoutCookie: true }),
  asyncHandler(async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({
        error: 'InvalidToken',
        message: 'Invalid or expired password reset token.',
      });
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      return res.status(400).json({
        error: 'ValidationError',
        message: pwCheck.errors[0],
        details: pwCheck.errors,
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Passwords do not match.',
      });
    }

    const newHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const updatedUser = await consumePasswordReset(hashToken(token), newHash);
    if (!updatedUser) {
      return res.status(400).json({
        error: 'InvalidToken',
        message: 'This password reset link is invalid or has expired.',
      });
    }

    clearSessionCookie(req, res);
    return res.json({
      message: 'Your password has been updated. Please sign in with your new password.',
    });
  }),
);

// ---------------------------------------------------------------------------
// Authenticated Fitness & Onboarding routes (strictly scoped to req.user.id)
// ---------------------------------------------------------------------------

app.get(
  '/api/fitness',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = await getFitnessData(req.user.id);
    res.json(data);
  }),
);

app.put(
  '/api/fitness',
  requireAuth,
  requireCsrf(),
  asyncHandler(async (req, res) => {
    const { errors, clean } = validateFitnessPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'ValidationError',
        message: errors[0],
        details: errors,
      });
    }

    const saved = await saveFitnessData(req.user.id, clean);
    return res.json(saved);
  }),
);

// Regenerate a personalized workout plan using Gemini AI for the signed-in user.
app.post(
  '/api/fitness/generate',
  requireAuth,
  requireCsrf(),
  asyncHandler(async (req, res) => {
    const current = await getFitnessData(req.user.id);
    const nextVariant = (current.variant || 0) + 1;
    const reqPrefs = req.body?.preferences;

    const preferences =
      reqPrefs && typeof reqPrefs === 'object'
        ? {
            goal: reqPrefs.goal || current.preferences.goal,
            days: Array.isArray(reqPrefs.days) ? reqPrefs.days : current.preferences.days,
            equipment: Array.isArray(reqPrefs.equipment)
              ? reqPrefs.equipment
              : current.preferences.equipment,
            minutesPerSession: Number(reqPrefs.minutesPerSession) || current.preferences.minutesPerSession,
          }
        : current.preferences;

    const aiResult = await generatePersonalizedPlanWithAI({
      onboarding: current.onboardingProfile,
      preferences,
      variationSeed: nextVariant,
    });

    const saved = await saveFitnessData(req.user.id, {
      preferences: aiResult.preferences,
      plan: aiResult.plan,
      log: current.log,
      variant: nextVariant,
      planSummary: aiResult.planSummary,
    });

    return res.json(saved);
  }),
);

// Save one-time onboarding profile against the authenticated user's ID and
// generate their personalized AI workout plan.
app.post(
  '/api/users',
  requireAuth,
  requireCsrf(),
  asyncHandler(async (req, res) => {
    if (req.user.onboardingCompleted) {
      return res.status(409).json({
        error: 'OnboardingAlreadyCompleted',
        message: 'Your onboarding profile has already been completed.',
      });
    }

    const { errors, clean } = validateOnboardingSubmission(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'ValidationError',
        message: errors[0],
        details: errors,
      });
    }

    const aiResult = await generatePersonalizedPlanWithAI({
      onboarding: clean,
    });

    const { onboarding, fitness } = await saveOnboardingForUser(req.user.id, clean, aiResult);
    res.status(201).json({
      message: 'Personalized AI plan generated and profile saved.',
      userId: req.user.id,
      user: onboarding,
      fitness,
    });
  }),
);

// Return only the authenticated user's own onboarding record (no cross-user access).
app.get(
  '/api/users',
  requireAuth,
  asyncHandler(async (req, res) => {
    const users = await listUsersForAccount(req.user.id);
    res.json({ count: users.length, users });
  }),
);

// ---------------------------------------------------------------------------
// Authenticated FitPlanner AI Assistant Chatbot routes
// ---------------------------------------------------------------------------

app.get(
  '/api/chat/status',
  requireAuth,
  (_req, res) => {
    res.json({
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    });
  },
);

app.post(
  '/api/chat',
  requireAuth,
  requireCsrf(),
  chatLimiter,
  asyncHandler(async (req, res) => {
    const { errors, clean } = validateChatMessageInput(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'ValidationError',
        message: errors[0],
        details: errors,
      });
    }

    const result = await runFitnessChatbotTurn({
      userId: req.user.id,
      message: clean.message,
      history: clean.history,
    });
    return res.json(result);
  }),
);

app.post(
  '/api/exercises/find',
  requireAuth,
  requireCsrf(),
  chatLimiter,
  asyncHandler(async (req, res) => {
    const { clean } = validateExerciseFinderInput(req.body);
    const result = await findExercisesWithAI({
      userId: req.user.id,
      ...clean,
    });
    return res.json(result);
  }),
);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'NotFound', message: 'Route not found.' });
});

// Serve the built React frontend and fall back to index.html for SPA routes.
const FRONTEND_INDEX = path.join(FRONTEND_DIST, 'index.html');
const ROOT_DIR = path.resolve(__dirname, '../..');

if (!fs.existsSync(FRONTEND_INDEX)) {
  console.log('[fitness-planner] frontend/dist missing — building frontend...');
  const builder = spawn('npm', ['run', 'build:frontend'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });
  builder.on('error', (err) => {
    console.error('[fitness-planner] Frontend build failed to launch:', err);
  });
}

app.use(express.static(FRONTEND_DIST));
app.get('*', (_req, res) => {
  if (!fs.existsSync(FRONTEND_INDEX)) {
    return res
      .status(503)
      .type('html')
      .send('<!doctype html><html><body style="background:#F4F3EE;color:#202820;font-family:sans-serif;display:grid;place-items:center;height:100vh"><div>Building FitPlanner studio… Refresh in a moment.</div></body></html>');
  }
  return res.sendFile(FRONTEND_INDEX);
});

// Final error handler (4 args are required for Express to treat it as one).
app.use((err, _req, res, _next) => {
  if (err instanceof FirebaseAuthError) {
    return res.status(err.status).json({ error: err.code, message: err.message });
  }
  if (err instanceof AiServiceError) {
    return res.status(err.status).json({ error: err.code, message: err.message });
  }
  console.error('[fitness-planner] Unhandled error:', err);
  return res
    .status(500)
    .json({ error: 'ServerError', message: 'Something went wrong on the server.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Fitness Planner listening on http://0.0.0.0:${PORT}`);
  console.log(`Database workbook: ${USERS_FILE}`);
});
