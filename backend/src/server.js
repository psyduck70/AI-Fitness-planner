// ---------------------------------------------------------------------------
// Personal Fitness Planner — REST API.
//
// Small Express server that receives the onboarding questionnaire, validates
// it, stores the answers in an Excel workbook and returns a unique user ID.
// ---------------------------------------------------------------------------

import express from 'express';
import cors from 'cors';
import { addUser, listUsers, USERS_FILE } from './services/userStore.js';

const PORT = Number(process.env.PORT) || 5001;

// Allowed option values — kept in sync with the frontend questionnaire.
const MOTIVATIONS = ['Lose Fat', 'Build Muscle', 'Get Stronger', 'All', 'Other'];
const EXPERIENCE_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const ACTIVITY_LEVELS = [
  'Sedentary',
  'Light Active',
  'Moderate Active',
  'Very Active',
  'Extra Active',
];

// Focus-area groups — kept in sync with frontend `data/anatomy.ts`.
// `full_body` is accepted but the frontend sends the 7 real groups explicitly.
const FOCUS_GROUPS = [
  'abs',
  'arms',
  'back',
  'chest',
  'glutes',
  'legs',
  'shoulder',
  'full_body',
];

const app = express();
app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'] }));
app.use(express.json({ limit: '1mb' }));

/** Wrap async handlers so rejected promises reach the error middleware. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Validate a raw questionnaire submission and return cleaned values. */
function validateSubmission(body = {}) {
  const errors = [];
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  if (fullName.length < 2 || fullName.length > 60) {
    errors.push('Full name must be between 2 and 60 characters.');
  }
  if (!MOTIVATIONS.includes(body.motivation)) {
    errors.push('Please choose a valid motivation.');
  }
  if (!EXPERIENCE_LEVELS.includes(body.experienceLevel)) {
    errors.push('Please choose a valid experience level.');
  }
  if (!ACTIVITY_LEVELS.includes(body.activityLevel)) {
    errors.push('Please choose a valid activity level.');
  }
  const daysPerWeek = Number(body.daysPerWeek);
  if (!Number.isInteger(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) {
    errors.push('Days per week must be a whole number between 1 and 7.');
  }
  const sessionDuration = Number(body.sessionDuration);
  if (!Number.isFinite(sessionDuration) || sessionDuration < 5 || sessionDuration > 300) {
    errors.push('Session duration must be between 5 and 300 minutes.');
  }
  const rawFocusAreas = Array.isArray(body.focusAreas) ? body.focusAreas : [];
  const focusAreas = [...new Set(rawFocusAreas)].filter((group) => FOCUS_GROUPS.includes(group));
  if (focusAreas.length === 0) {
    errors.push('Please choose at least one focus area.');
  }

  return {
    errors,
    clean: {
      fullName,
      motivation: body.motivation,
      experienceLevel: body.experienceLevel,
      activityLevel: body.activityLevel,
      focusAreas,
      daysPerWeek,
      sessionDuration,
    },
  };
}

// Health check so the frontend (or you) can confirm the API is up.
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'fitness-planner-backend' });
});

// Create a new user from the onboarding questionnaire.
app.post(
  '/api/users',
  asyncHandler(async (req, res) => {
    const { errors, clean } = validateSubmission(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'ValidationError',
        message: errors[0],
        details: errors,
      });
    }
    const user = await addUser(clean);
    res.status(201).json({ message: 'User saved.', userId: user.userId, user });
  }),
);

// List every stored user (useful for verifying the generated spreadsheet).
app.get(
  '/api/users',
  asyncHandler(async (_req, res) => {
    const users = await listUsers();
    res.json({ count: users.length, users });
  }),
);

app.use((_req, res) => {
  res.status(404).json({ error: 'NotFound', message: 'Route not found.' });
});

// Final error handler (4 args are required for Express to treat it as one).
app.use((err, _req, res, _next) => {
  console.error('[fitness-planner] Unhandled error:', err);
  res.status(500).json({ error: 'ServerError', message: 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log(`Fitness Planner API listening on http://localhost:${PORT}`);
  console.log(`Users are stored in: ${USERS_FILE}`);
});
