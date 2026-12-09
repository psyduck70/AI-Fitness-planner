// ---------------------------------------------------------------------------
// Input validation & sanitization for auth, onboarding, and fitness data.
// ---------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MOTIVATIONS = ['Lose Fat', 'Build Muscle', 'Get Stronger', 'All', 'Other'];
export const EXPERIENCE_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const ACTIVITY_LEVELS = [
  'Sedentary',
  'Light Active',
  'Moderate Active',
  'Very Active',
  'Extra Active',
];
export const FOCUS_GROUPS = [
  'abs',
  'arms',
  'back',
  'chest',
  'glutes',
  'legs',
  'shoulder',
  'full_body',
];

const GOALS = ['weight-loss', 'muscle-building', 'general-fitness', 'flexibility', 'endurance'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const EQUIPMENT = ['none', 'dumbbells', 'resistance-bands', 'full-gym'];

/** Strip ASCII control characters and trim whitespace. */
export function sanitizeText(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

/** Normalize and validate an email address. */
export function normalizeEmail(value) {
  const cleaned = sanitizeText(value, 254).toLowerCase();
  if (!cleaned || cleaned.length > 254 || !EMAIL_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Enforce strong password policy:
 * - 12 to 128 characters
 * - at least 1 uppercase, 1 lowercase, 1 number, 1 special character
 */
export function validatePasswordStrength(password) {
  const errors = [];
  if (typeof password !== 'string') {
    return { valid: false, errors: ['Password is required.'] };
  }
  if (password.length < 12) {
    errors.push('Password must be at least 12 characters long.');
  }
  if (password.length > 128) {
    errors.push('Password must be 128 characters or fewer.');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must include at least one uppercase letter.');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must include at least one lowercase letter.');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('Password must include at least one number.');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must include at least one special character.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateSignupInput(body = {}) {
  const errors = [];
  const fullName = sanitizeText(body.fullName, 60);
  if (fullName.length < 2 || fullName.length > 60) {
    errors.push('Full name must be between 2 and 60 characters.');
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    errors.push('Please enter a valid email address.');
  }

  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const pwCheck = validatePasswordStrength(password);
  if (!pwCheck.valid) {
    errors.push(...pwCheck.errors);
  }

  if (password !== confirmPassword) {
    errors.push('Passwords do not match.');
  }

  if (body.acceptedTerms !== true) {
    errors.push('Please accept the Terms and Conditions to create an account.');
  }

  return {
    errors,
    clean: { fullName, email, password },
  };
}

export function validateLoginInput(body = {}) {
  const errors = [];
  const email = normalizeEmail(body.email);
  if (!email) {
    errors.push('Please enter a valid email address.');
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (!password || password.length > 128) {
    errors.push('Password is required.');
  }

  const rememberMe = Boolean(body.rememberMe);
  return {
    errors,
    clean: { email, password, rememberMe },
  };
}

export function validateOnboardingSubmission(body = {}) {
  const errors = [];
  const fullName = sanitizeText(body.fullName, 60);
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

export function validateFitnessPayload(body = {}) {
  const errors = [];
  const prefs = body.preferences;
  if (!prefs || typeof prefs !== 'object') {
    errors.push('Preferences are required.');
  } else {
    if (!GOALS.includes(prefs.goal)) {
      errors.push('Invalid fitness goal.');
    }
    if (!Array.isArray(prefs.days) || prefs.days.some((d) => !DAYS.includes(d))) {
      errors.push('Invalid workout days.');
    }
    if (
      !Array.isArray(prefs.equipment) ||
      prefs.equipment.length === 0 ||
      prefs.equipment.some((e) => !EQUIPMENT.includes(e))
    ) {
      errors.push('Invalid equipment selection.');
    }
    const mins = Number(prefs.minutesPerSession);
    if (!Number.isFinite(mins) || mins < 5 || mins > 300) {
      errors.push('Invalid minutes per session.');
    }
  }

  if (!Array.isArray(body.plan) || body.plan.length !== 7) {
    errors.push('Weekly plan must contain 7 days.');
  }

  if (!Array.isArray(body.log)) {
    errors.push('Workout log must be an array.');
  }

  const variant = Number.isInteger(body.variant) && body.variant >= 0 ? body.variant : 0;

  if (errors.length > 0) {
    return { errors, clean: null };
  }

  const cleanPlan = body.plan.map((day) => ({
    day: DAYS.includes(day?.day) ? day.day : 'Mon',
    isRest: Boolean(day?.isRest),
    label: sanitizeText(day?.label || 'Rest & Recovery', 80),
    activities: Array.isArray(day?.activities)
      ? day.activities.slice(0, 30).map((act) => ({
          id: sanitizeText(act?.id || '', 64),
          exerciseId: sanitizeText(act?.exerciseId || '', 64),
          name: sanitizeText(act?.name || '', 100),
          category: sanitizeText(act?.category || 'Strength', 40),
          durationMin: Math.max(1, Math.min(300, Number(act?.durationMin) || 5)),
          sets: Math.max(1, Math.min(20, Number(act?.sets) || 3)),
          reps: Math.max(0, Math.min(500, Number(act?.reps) || 0)),
          target: sanitizeText(act?.target || '', 60),
          completed: Boolean(act?.completed),
        }))
      : [],
  }));

  const cleanLog = body.log.slice(0, 500).map((entry) => ({
    id: sanitizeText(entry?.id || '', 64),
    date: sanitizeText(entry?.date || '', 20),
    exerciseId: sanitizeText(entry?.exerciseId || '', 64),
    exerciseName: sanitizeText(entry?.exerciseName || '', 100),
    reps: Math.max(0, Math.min(1000, Number(entry?.reps) || 0)),
    durationSeconds: Math.max(0, Math.min(86400, Number(entry?.durationSeconds) || 0)),
    completed: Boolean(entry?.completed),
    notes: sanitizeText(entry?.notes || '', 500),
    createdAt: sanitizeText(entry?.createdAt || new Date().toISOString(), 40),
  }));

  return {
    errors: [],
    clean: {
      preferences: {
        goal: prefs.goal,
        days: [...new Set(prefs.days)],
        equipment: [...new Set(prefs.equipment)],
        minutesPerSession: Number(prefs.minutesPerSession),
      },
      plan: cleanPlan,
      log: cleanLog,
      variant,
    },
  };
}

export function validateChatMessageInput(body = {}) {
  const errors = [];
  const message = sanitizeText(body?.message, 2000);
  if (!message) {
    errors.push('Please enter a message for the FitPlanner AI Assistant.');
  }

  const rawHistory = Array.isArray(body?.history) ? body.history.slice(-16) : [];
  const history = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
    const text = sanitizeText(item.text, 2000);
    if (role && text) {
      history.push({ role, text });
    }
  }

  return {
    errors,
    clean: {
      message,
      history,
    },
  };
}

export function validateExerciseFinderInput(body = {}) {
  const query = sanitizeText(body?.query || '', 300);
  const muscleGroup = sanitizeText(body?.muscleGroup || 'All', 40) || 'All';
  const equipment = sanitizeText(body?.equipment || 'All', 40) || 'All';
  const difficulty = sanitizeText(body?.difficulty || 'All', 40) || 'All';
  const category = sanitizeText(body?.category || 'All', 40) || 'All';

  const validGroups = new Set(['All', ...FOCUS_GROUPS]);
  const validEquip = new Set(['All', ...EQUIPMENT]);
  const validDiff = new Set(['All', ...EXPERIENCE_LEVELS]);
  const validCats = new Set(['All', 'Cardio', 'Strength', 'Flexibility', 'Core']);

  return {
    errors: [],
    clean: {
      query,
      muscleGroup: validGroups.has(muscleGroup) ? muscleGroup : 'All',
      equipment: validEquip.has(equipment) ? equipment : 'All',
      difficulty: validDiff.has(difficulty) ? difficulty : 'All',
      category: validCats.has(category) ? category : 'All',
    },
  };
}

