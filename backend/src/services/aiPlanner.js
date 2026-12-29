// ---------------------------------------------------------------------------
// Server-side Gemini AI workout plan generator using @google/genai.
//
// Generates a personalized 7-day FitPlanner workout schedule from the user's
// 7-step onboarding answers (or updated My Plan preferences) using real
// exercises from the FitPlanner library.
// ---------------------------------------------------------------------------

import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_PREFERENCES,
  daysForFrequency,
  mapMotivationToGoal,
} from './planDefaults.js';

const MODEL_NAME = 'gemini-3.5-flash-lite';
const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Canonical catalog mirroring frontend/src/data/exercises.ts so AI-selected
// exercises resolve cleanly to instructions, categories, and muscle maps.
const EXERCISE_CATALOG = [
  { id: 'ex-brisk-walk', name: 'Brisk Walk', category: 'Cardio', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 25, defaultReps: 0, recommendation: '20-30 minutes', muscles: 'quadriceps, calves, glutes' },
  { id: 'ex-jog-in-place', name: 'Jog in Place', category: 'Cardio', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 6, defaultReps: 0, recommendation: '3 x 60 seconds', muscles: 'quadriceps, calves' },
  { id: 'ex-jumping-jacks', name: 'Jumping Jacks', category: 'Cardio', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 5, defaultReps: 30, recommendation: '3 x 30 reps', muscles: 'shoulders, calves, legs' },
  { id: 'ex-stationary-bike', name: 'Stationary Bike', category: 'Cardio', equipment: 'full-gym', difficulty: 'Beginner', estimatedMinutes: 25, defaultReps: 0, recommendation: '20-25 minutes', muscles: 'quadriceps, calves, glutes' },
  { id: 'ex-treadmill-intervals', name: 'Treadmill Intervals', category: 'Cardio', equipment: 'full-gym', difficulty: 'Intermediate', estimatedMinutes: 18, defaultReps: 6, recommendation: '6 intervals', muscles: 'quadriceps, calves, hamstrings' },
  { id: 'ex-band-high-knees', name: 'High Knees', category: 'Cardio', equipment: 'none', difficulty: 'Intermediate', estimatedMinutes: 6, defaultReps: 0, recommendation: '4 x 30 seconds', muscles: 'quadriceps, abs, calves' },
  { id: 'ex-bodyweight-squat', name: 'Bodyweight Squat', category: 'Strength', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 8, defaultReps: 12, recommendation: '3 sets x 12 reps', muscles: 'quadriceps, glutes, hamstrings' },
  { id: 'ex-knee-pushup', name: 'Knee Push-up', category: 'Strength', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 7, defaultReps: 8, recommendation: '3 sets x 8 reps', muscles: 'chest, arms, shoulders' },
  { id: 'ex-glute-bridge', name: 'Glute Bridge', category: 'Strength', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 7, defaultReps: 15, recommendation: '3 sets x 15 reps', muscles: 'glutes, hamstrings, back' },
  { id: 'ex-lunge', name: 'Alternating Lunge', category: 'Strength', equipment: 'none', difficulty: 'Intermediate', estimatedMinutes: 9, defaultReps: 10, recommendation: '3 sets x 10 per leg', muscles: 'legs, glutes' },
  { id: 'ex-dumbbell-row', name: 'Dumbbell Row', category: 'Strength', equipment: 'dumbbells', difficulty: 'Beginner', estimatedMinutes: 9, defaultReps: 10, recommendation: '3 sets x 10 per arm', muscles: 'back, arms' },
  { id: 'ex-dumbbell-shoulder-press', name: 'Dumbbell Shoulder Press', category: 'Strength', equipment: 'dumbbells', difficulty: 'Intermediate', estimatedMinutes: 9, defaultReps: 10, recommendation: '3 sets x 10 reps', muscles: 'shoulders, arms' },
  { id: 'ex-dumbbell-curl', name: 'Dumbbell Bicep Curl', category: 'Strength', equipment: 'dumbbells', difficulty: 'Beginner', estimatedMinutes: 7, defaultReps: 12, recommendation: '3 sets x 12 reps', muscles: 'arms' },
  { id: 'ex-band-squat', name: 'Resistance Band Squat', category: 'Strength', equipment: 'resistance-bands', difficulty: 'Beginner', estimatedMinutes: 8, defaultReps: 12, recommendation: '3 sets x 12 reps', muscles: 'legs, glutes' },
  { id: 'ex-band-row', name: 'Band Seated Row', category: 'Strength', equipment: 'resistance-bands', difficulty: 'Beginner', estimatedMinutes: 8, defaultReps: 12, recommendation: '3 sets x 12 reps', muscles: 'back, arms' },
  { id: 'ex-goblet-squat', name: 'Goblet Squat', category: 'Strength', equipment: 'full-gym', difficulty: 'Intermediate', estimatedMinutes: 10, defaultReps: 10, recommendation: '4 sets x 10 reps', muscles: 'legs, glutes, abs' },
  { id: 'ex-lat-pulldown', name: 'Lat Pulldown', category: 'Strength', equipment: 'full-gym', difficulty: 'Beginner', estimatedMinutes: 9, defaultReps: 10, recommendation: '3 sets x 10 reps', muscles: 'back, arms' },
  { id: 'ex-bench-press', name: 'Bench Press', category: 'Strength', equipment: 'full-gym', difficulty: 'Intermediate', estimatedMinutes: 10, defaultReps: 8, recommendation: '4 sets x 8 reps', muscles: 'chest, arms, shoulders' },
  { id: 'ex-barbell-squat', name: 'Barbell Squat', category: 'Strength', equipment: 'full-gym', difficulty: 'Intermediate', estimatedMinutes: 11, defaultReps: 8, recommendation: '4 sets x 8 reps', muscles: 'legs, glutes' },
  { id: 'ex-hamstring-stretch', name: 'Seated Hamstring Stretch', category: 'Flexibility', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 4, defaultReps: 0, recommendation: '30 seconds per leg', muscles: 'legs, glutes, back' },
  { id: 'ex-cat-cow', name: 'Cat-Cow Stretch', category: 'Flexibility', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 5, defaultReps: 10, recommendation: '10 slow rounds', muscles: 'back, abs' },
  { id: 'ex-shoulder-band-stretch', name: 'Band Shoulder Stretch', category: 'Flexibility', equipment: 'resistance-bands', difficulty: 'Beginner', estimatedMinutes: 4, defaultReps: 3, recommendation: '30 seconds x 3', muscles: 'shoulders, chest, back' },
  { id: 'ex-hip-flexor-stretch', name: 'Half-Kneeling Hip Flexor Stretch', category: 'Flexibility', equipment: 'none', difficulty: 'Intermediate', estimatedMinutes: 4, defaultReps: 0, recommendation: '30 seconds per side', muscles: 'legs, glutes' },
  { id: 'ex-plank', name: 'Forearm Plank', category: 'Core', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 6, defaultReps: 0, recommendation: '3 x 20-40 seconds', muscles: 'abs, shoulders' },
  { id: 'ex-dead-bug', name: 'Dead Bug', category: 'Core', equipment: 'none', difficulty: 'Beginner', estimatedMinutes: 7, defaultReps: 10, recommendation: '3 sets x 10 per side', muscles: 'abs' },
  { id: 'ex-leg-raise', name: 'Lying Leg Raise', category: 'Core', equipment: 'none', difficulty: 'Intermediate', estimatedMinutes: 7, defaultReps: 10, recommendation: '3 sets x 10 reps', muscles: 'abs, legs' },
  { id: 'ex-cable-woodchop', name: 'Cable Woodchop', category: 'Core', equipment: 'full-gym', difficulty: 'Intermediate', estimatedMinutes: 8, defaultReps: 12, recommendation: '3 sets x 12 per side', muscles: 'abs, shoulders, back' },
];

const EXERCISE_BY_ID = Object.fromEntries(EXERCISE_CATALOG.map((ex) => [ex.id, ex]));

export class AiServiceError extends Error {
  constructor(message, status = 500, code = 'AiServiceError') {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
    this.code = code;
  }
}

const PLAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    goal: {
      type: Type.STRING,
      description:
        'Mapped goal: weight-loss, muscle-building, general-fitness, flexibility, or endurance.',
    },
    planSummary: {
      type: Type.STRING,
      description:
        'A concise 1-2 sentence coaching explanation of why this weekly plan suits the user profile.',
    },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          day: { type: Type.STRING, description: 'Mon, Tue, Wed, Thu, Fri, Sat, or Sun' },
          isRest: { type: Type.BOOLEAN },
          label: {
            type: Type.STRING,
            description: 'Short session focus title (e.g. "Upper Body & Core" or "Rest & Recovery").',
          },
          activities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                exerciseId: { type: Type.STRING, description: 'Exact ID from the exercise catalog.' },
                sets: { type: Type.INTEGER },
                reps: { type: Type.INTEGER },
                durationMin: { type: Type.INTEGER },
                target: { type: Type.STRING, description: 'e.g. "3 x 12 reps" or "20 min"' },
              },
              required: ['exerciseId', 'sets', 'reps', 'durationMin', 'target'],
            },
          },
        },
        required: ['day', 'isRest', 'label', 'activities'],
      },
    },
  },
  required: ['goal', 'planSummary', 'days'],
};

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new AiServiceError(
      'AI plan generation requires a Gemini API key in Settings > Secrets.',
      500,
      'MissingApiKey',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapAiError(err) {
  if (err instanceof AiServiceError) return err;
  const status = Number(err?.status) || 500;
  const msg = String(err?.message || '');
  console.error(`[aiPlanner] Gemini request failed (status=${status}): ${msg.slice(0, 300)}`);

  if (/API_KEY_INVALID|API key not valid|invalid api key/i.test(msg)) {
    return new AiServiceError(
      'The configured Gemini API key appears invalid. Please check Settings > Secrets.',
      400,
      'API_KEY_INVALID',
    );
  }
  if (status === 400) {
    return new AiServiceError(
      'The AI plan request was rejected by Gemini. Please try again.',
      400,
      'INVALID_ARGUMENT',
    );
  }
  if (status === 403 || msg.includes('PERMISSION_DENIED')) {
    return new AiServiceError(
      'Gemini API access was denied for the current key. Please check Settings > Secrets.',
      403,
      'PERMISSION_DENIED',
    );
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return new AiServiceError(
      'AI plan generation quota was temporarily exceeded. Please try again shortly.',
      429,
      'RESOURCE_EXHAUSTED',
    );
  }
  if (status === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return new AiServiceError(
      'AI plan generation is experiencing temporary high demand. Please try again in a moment.',
      503,
      'ServiceUnavailable',
    );
  }
  if (status === 404 || msg.includes('NOT_FOUND')) {
    return new AiServiceError(
      'The requested AI model was not found.',
      500,
      'MODEL_NOT_FOUND',
    );
  }
  return new AiServiceError(
    'Unable to generate your AI workout plan right now. Please try again.',
    500,
    'AiUpstreamError',
  );
}

function parseJsonResponse(rawText) {
  let cleaned = (rawText ?? '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  return JSON.parse(cleaned);
}

async function generatePlanJsonWithRetry(ai, params, maxAttempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent(params);
      const text = (response.text ?? '').trim();
      try {
        return parseJsonResponse(text);
      } catch {
        console.warn(`[aiPlanner] Invalid JSON response (attempt ${attempt}/${maxAttempts})`);
        lastError = new AiServiceError(
          'AI returned an invalid plan format. Please try again.',
          500,
          'InvalidAiFormat',
        );
      }
    } catch (err) {
      lastError = err;
      const status = Number(err?.status);
      if (status && status >= 400 && status < 500 && status !== 429) {
        throw mapAiError(err);
      }
      if (attempt < maxAttempts) {
        console.warn(
          `[aiPlanner] Transient Gemini failure (attempt ${attempt}/${maxAttempts}, status=${status || 'unknown'}), retrying...`,
        );
      }
    }
    if (attempt < maxAttempts) {
      const delayMs = 450 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 200);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw mapAiError(lastError);
}

function normalizeAiPlan(raw, preferences, onboarding) {
  const validGoals = new Set([
    'weight-loss',
    'muscle-building',
    'general-fitness',
    'flexibility',
    'endurance',
  ]);
  const goal = validGoals.has(raw?.goal) ? raw.goal : preferences.goal;
  const activeDays = new Set(preferences.days);
  const allowedEquipment = new Set(preferences.equipment);

  const aiDayMap = new Map();
  if (Array.isArray(raw?.days)) {
    for (const d of raw.days) {
      if (d && DAY_ORDER.includes(d.day)) {
        aiDayMap.set(d.day, d);
      }
    }
  }

  const fallbackPool = EXERCISE_CATALOG.filter(
    (ex) => ex.equipment === 'none' || allowedEquipment.has(ex.equipment),
  );

  const plan = DAY_ORDER.map((day, dayIndex) => {
    if (!activeDays.has(day)) {
      return {
        day,
        isRest: true,
        label: 'Rest & Recovery',
        activities: [],
      };
    }

    const aiDay = aiDayMap.get(day);
    const rawActivities = Array.isArray(aiDay?.activities) ? aiDay.activities : [];
    const seenIds = new Set();
    const activities = [];

    for (const item of rawActivities) {
      const ex = EXERCISE_BY_ID[item?.exerciseId];
      if (!ex || seenIds.has(ex.id)) continue;
      seenIds.add(ex.id);

      const sets = Math.max(1, Math.min(8, Number(item.sets) || 3));
      const reps = Math.max(0, Math.min(100, Number(item.reps) ?? ex.defaultReps));
      const durationMin = Math.max(
        3,
        Math.min(60, Number(item.durationMin) || ex.estimatedMinutes),
      );
      const target =
        typeof item.target === 'string' && item.target.trim()
          ? item.target.trim().slice(0, 60)
          : reps > 0
            ? `${sets} × ${reps} reps`
            : ex.recommendation;

      activities.push({
        id: `act-${day.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}`,
        exerciseId: ex.id,
        name: ex.name,
        category: ex.category,
        durationMin,
        sets,
        reps,
        target,
        completed: false,
      });

      if (activities.length >= 6) break;
    }

    // Ensure every scheduled training day has at least 3 valid exercises.
    let cursor = dayIndex * 2;
    while (activities.length < 3 && fallbackPool.length > 0 && cursor < dayIndex * 2 + fallbackPool.length) {
      const ex = fallbackPool[cursor % fallbackPool.length];
      cursor++;
      if (seenIds.has(ex.id)) continue;
      seenIds.add(ex.id);
      const sets = goal === 'muscle-building' ? 4 : 3;
      activities.push({
        id: `act-${day.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}`,
        exerciseId: ex.id,
        name: ex.name,
        category: ex.category,
        durationMin: ex.estimatedMinutes,
        sets,
        reps: ex.defaultReps,
        target: ex.defaultReps > 0 ? `${sets} × ${ex.defaultReps} reps` : ex.recommendation,
        completed: false,
      });
    }

    const label =
      typeof aiDay?.label === 'string' && aiDay.label.trim() && aiDay.label.trim() !== 'Rest & Recovery'
        ? aiDay.label.trim().slice(0, 60)
        : `${activities.length} exercises`;

    return {
      day,
      isRest: false,
      label,
      activities,
    };
  });

  const planSummary =
    typeof raw?.planSummary === 'string' && raw.planSummary.trim()
      ? raw.planSummary.trim().slice(0, 400)
      : `Personalized ${preferences.days.length}-day ${goal.replace('-', ' ')} schedule tailored to ${onboarding?.experienceLevel || 'your'} training level.`;

  return {
    preferences: { ...preferences, goal },
    plan,
    planSummary,
  };
}

/**
 * Generate a personalized weekly workout plan using Gemini.
 * @param {{ onboarding?: any, preferences?: any, variationSeed?: number }} input
 */
export async function generatePersonalizedPlanWithAI({
  onboarding = null,
  preferences = null,
  variationSeed = 0,
}) {
  const ai = getClient();

  const resolvedPrefs = preferences
    ? {
        goal: preferences.goal || DEFAULT_PREFERENCES.goal,
        days:
          Array.isArray(preferences.days) && preferences.days.length > 0
            ? preferences.days
            : DEFAULT_PREFERENCES.days,
        equipment:
          Array.isArray(preferences.equipment) && preferences.equipment.length > 0
            ? preferences.equipment
            : DEFAULT_PREFERENCES.equipment,
        minutesPerSession: Math.max(
          15,
          Math.min(180, Number(preferences.minutesPerSession) || DEFAULT_PREFERENCES.minutesPerSession),
        ),
      }
    : {
        goal: mapMotivationToGoal(onboarding?.motivation),
        days: daysForFrequency(onboarding?.daysPerWeek),
        equipment: DEFAULT_PREFERENCES.equipment,
        minutesPerSession: Math.max(
          15,
          Math.min(180, Number(onboarding?.sessionDuration) || 40),
        ),
      };

  const catalogLines = EXERCISE_CATALOG.map(
    (ex) =>
      `- ${ex.id} | ${ex.name} | category=${ex.category} | equipment=${ex.equipment} | level=${ex.difficulty} | mins=${ex.estimatedMinutes} | muscles=${ex.muscles} | default=${ex.recommendation}`,
  ).join('\n');

  const profileSummary = onboarding
    ? [
        `Name: ${onboarding.fullName}`,
        `Motivation: ${onboarding.motivation}`,
        `Experience Level: ${onboarding.experienceLevel}`,
        `Current Activity Level: ${onboarding.activityLevel}`,
        `Focus Muscle Areas: ${Array.isArray(onboarding.focusAreas) ? onboarding.focusAreas.join(', ') : onboarding.focusAreas || 'full_body'}`,
        `Target Days Per Week: ${onboarding.daysPerWeek}`,
        `Preferred Session Duration: ${onboarding.sessionDuration} minutes`,
      ].join('\n')
    : 'No onboarding questionnaire provided; use the current plan preferences below.';

  const prompt = [
    'Design a safe, balanced, personalized 7-day workout schedule (Mon through Sun) for this user.',
    '',
    'User Profile:',
    profileSummary,
    '',
    'Scheduling Constraints:',
    `- Mapped Goal: ${resolvedPrefs.goal}`,
    `- Exact Training Days (must have isRest=false and 3-5 exercises): ${resolvedPrefs.days.join(', ')}`,
    `- Rest Days (all other days of the week must have isRest=true, label="Rest & Recovery", activities=[])`,
    `- Available Equipment: ${resolvedPrefs.equipment.join(', ')} (also always allow equipment="none")`,
    `- Target Duration Per Training Session: ~${resolvedPrefs.minutesPerSession} minutes`,
    variationSeed > 0 ? `- Variation Seed: ${variationSeed} (offer a fresh exercise rotation)` : '',
    '',
    'Allowed Exercise Catalog (use ONLY exerciseId values from this list):',
    catalogLines,
  ]
    .filter(Boolean)
    .join('\n');

  const parsed = await generatePlanJsonWithRetry(ai, {
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'You are FitPlanner AI, an evidence-based strength and conditioning coach. Return valid JSON matching the schema. Prioritize the user focus muscle areas, respect experience/activity levels and equipment constraints, and balance effort with recovery.',
      responseMimeType: 'application/json',
      responseSchema: PLAN_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    },
  });

  return normalizeAiPlan(parsed, resolvedPrefs, onboarding);
}
