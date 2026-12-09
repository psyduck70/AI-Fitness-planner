// ---------------------------------------------------------------------------
// Authenticated per-user FitPlanner database tools for the AI chatbot.
//
// SECURITY INVARIANT: Every function accepts `userId` strictly from the
// authenticated server session (`req.user.id`), never from model arguments or
// request body user identifiers.
// ---------------------------------------------------------------------------

import crypto from 'node:crypto';
import { EXERCISE_BY_ID, EXERCISES_CATALOG, formatExerciseDetails } from './exerciseCatalog.js';
import { buildDefaultPlan } from './planDefaults.js';
import { getFitnessData, saveFitnessData } from './userStore.js';

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const VALID_GOALS = new Set([
  'weight-loss',
  'muscle-building',
  'general-fitness',
  'flexibility',
  'endurance',
]);
const VALID_EQUIPMENT = new Set(['none', 'dumbbells', 'resistance-bands', 'full-gym']);

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentWeekDates() {
  const now = new Date();
  const utcDay = now.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMon = utcDay === 0 ? -6 : 1 - utcDay;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diffToMon));
  return DAY_ORDER.map((_, idx) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + idx);
    return d.toISOString().slice(0, 10);
  });
}

function formatPlanSummary(plan) {
  return plan.map((day) => ({
    day: day.day,
    isRest: Boolean(day.isRest),
    label: day.label,
    totalMinutes: (day.activities || []).reduce((sum, a) => sum + (Number(a.durationMin) || 0), 0),
    activities: (day.activities || []).map((a) => ({
      id: a.id,
      exerciseId: a.exerciseId,
      name: a.name,
      category: a.category,
      target: a.target,
      durationMin: a.durationMin,
      sets: a.sets,
      reps: a.reps,
      completed: Boolean(a.completed),
    })),
  }));
}

/**
 * Retrieve the authenticated user's fitness preferences, onboarding fitness
 * answers (excluding PII such as email), and current weekly workout schedule.
 */
export async function getUserFitnessContext(userId) {
  const data = await getFitnessData(userId);
  const onboarding = data.onboardingProfile
    ? {
        motivation: data.onboardingProfile.motivation,
        experienceLevel: data.onboardingProfile.experienceLevel,
        activityLevel: data.onboardingProfile.activityLevel,
        daysPerWeek: data.onboardingProfile.daysPerWeek,
        sessionDuration: data.onboardingProfile.sessionDuration,
        focusAreas: data.onboardingProfile.focusAreas,
      }
    : null;

  return {
    preferences: data.preferences,
    onboardingProfile: onboarding,
    planStrategySummary: data.planSummary || '',
    weeklyPlan: formatPlanSummary(data.plan || []),
  };
}

/**
 * Compute real workout progress & consistency statistics strictly from the
 * logged-in user's workout log and weekly schedule.
 */
export async function getUserWorkoutProgress(userId, period = 'this_week') {
  const data = await getFitnessData(userId);
  const log = Array.isArray(data.log) ? data.log : [];
  const plan = Array.isArray(data.plan) ? data.plan : [];

  const today = todayISO();
  const weekDates = new Set(getCurrentWeekDates());
  const sevenDaysAgo = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);

  const completedLogs = log.filter((entry) => entry.completed);
  const logsThisWeek = completedLogs.filter((entry) => weekDates.has(entry.date));
  const logsLast7Days = completedLogs.filter((entry) => entry.date >= sevenDaysAgo && entry.date <= today);

  const scopedLogs =
    period === 'all_time'
      ? completedLogs
      : period === 'last_7_days'
        ? logsLast7Days
        : logsThisWeek;

  const totalPlannedActivities = plan.reduce((sum, d) => sum + (d.activities?.length || 0), 0);
  const completedPlanActivities = plan.reduce(
    (sum, d) => sum + (d.activities?.filter((a) => a.completed).length || 0),
    0,
  );
  const restDaysCount = plan.filter((d) => d.isRest).length;
  const trainingDaysCount = plan.length - restDaysCount;

  const activeDaysInPeriod = new Set(scopedLogs.map((e) => e.date)).size;
  const totalMinutesInPeriod = Math.round(
    scopedLogs.reduce((sum, e) => sum + (Number(e.durationSeconds) || 0), 0) / 60,
  );

  // Category breakdown from completed exercises using library lookup
  const byCategory = { Cardio: 0, Strength: 0, Flexibility: 0, Core: 0 };
  for (const entry of scopedLogs) {
    const ex = EXERCISE_BY_ID[entry.exerciseId];
    if (ex && ex.category in byCategory) {
      byCategory[ex.category] += 1;
    }
  }

  return {
    period,
    currentDateUTC: today,
    weekRangeUTC: {
      start: [...weekDates][0],
      end: [...weekDates][6],
    },
    completedWorkoutsCount: scopedLogs.length,
    activeWorkoutDaysCount: activeDaysInPeriod,
    totalMinutesLogged: totalMinutesInPeriod,
    allTimeCompletedWorkouts: completedLogs.length,
    weeklyPlanStats: {
      trainingDays: trainingDaysCount,
      restDays: restDaysCount,
      plannedExercises: totalPlannedActivities,
      completedPlannedExercises: completedPlanActivities,
      planCompletionPercent:
        totalPlannedActivities > 0
          ? Math.round((completedPlanActivities / totalPlannedActivities) * 100)
          : 0,
    },
    categoryBreakdown: byCategory,
    recentWorkouts: completedLogs.slice(0, 8).map((e) => ({
      date: e.date,
      exerciseName: e.exerciseName,
      reps: e.reps,
      minutes: Math.max(1, Math.round((Number(e.durationSeconds) || 0) / 60)),
      notes: e.notes || '',
    })),
  };
}

/**
 * Search the FitPlanner Exercise Library by name, muscle, category, equipment,
 * or difficulty. Returns detailed instructions, muscles, and alternatives.
 */
export function searchExerciseLibrary({
  query = '',
  category = '',
  equipment = '',
  muscle = '',
  difficulty = '',
} = {}) {
  const q = String(query || '').trim().toLowerCase();
  const cat = String(category || '').trim().toLowerCase();
  const eq = String(equipment || '').trim().toLowerCase();
  const mus = String(muscle || '').trim().toLowerCase();
  const diff = String(difficulty || '').trim().toLowerCase();

  const MUSCLE_ALIASES = {
    quads: ['quadriceps', 'quad'],
    quad: ['quadriceps', 'quad'],
    abs: ['rectus_abdominis', 'obliques', 'abs'],
    core: ['rectus_abdominis', 'obliques', 'lower_back', 'abs'],
    chest: ['pectorals', 'chest'],
    pecs: ['pectorals', 'chest'],
    shoulders: ['deltoid_front', 'deltoid_side', 'deltoid_rear', 'shoulder'],
    shoulder: ['deltoid_front', 'deltoid_side', 'deltoid_rear', 'shoulder'],
    glutes: ['gluteus_maximus', 'gluteus_medius', 'glute'],
    glute: ['gluteus_maximus', 'gluteus_medius', 'glute'],
    back: ['lats', 'rhomboids', 'traps', 'lower_back', 'back'],
    arms: ['biceps', 'triceps', 'forearms'],
    legs: ['quadriceps', 'hamstrings', 'gluteus_maximus', 'calves', 'adductors'],
  };

  let matches = EXERCISES_CATALOG.filter((ex) => {
    if (cat && ex.category.toLowerCase() !== cat) return false;
    if (eq && ex.equipment.toLowerCase() !== eq && !(eq !== 'none' && ex.equipment === 'none')) {
      return false;
    }
    if (diff && ex.difficulty.toLowerCase() !== diff) return false;
    if (mus) {
      const musTerms = MUSCLE_ALIASES[mus] || [mus];
      const allMuscles = [...(ex.primaryMuscles || []), ...(ex.secondaryMuscles || [])].map((m) =>
        m.toLowerCase(),
      );
      const formatted = formatExerciseDetails(ex);
      const muscleText = [...formatted.primaryMuscles, ...formatted.secondaryMuscles]
        .join(' ')
        .toLowerCase();
      const matched = musTerms.some(
        (term) => allMuscles.some((m) => m.includes(term)) || muscleText.includes(term),
      );
      if (!matched) {
        return false;
      }
    }
    if (q) {
      const formatted = formatExerciseDetails(ex);
      const haystack = [
        ex.name,
        ex.category,
        ex.equipment,
        ex.difficulty,
        ex.instructions,
        ...formatted.primaryMuscles,
        ...formatted.secondaryMuscles,
      ]
        .join(' ')
        .toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      if (!tokens.every((t) => haystack.includes(t))) return false;
    }
    return true;
  });

  if (matches.length === 0 && q) {
    // Broaden to OR-matching tokens if strict AND matching found nothing.
    const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
    matches = EXERCISES_CATALOG.filter((ex) => {
      const formatted = formatExerciseDetails(ex);
      const haystack = [
        ex.name,
        ex.category,
        ...formatted.primaryMuscles,
        ...formatted.secondaryMuscles,
      ]
        .join(' ')
        .toLowerCase();
      return tokens.some((t) => haystack.includes(t));
    });
  }

  return {
    totalFound: matches.length,
    exercises: matches.slice(0, 8).map(formatExerciseDetails),
  };
}

/**
 * Safely modify the authenticated user's weekly plan or preferences in
 * backend/data/users.xlsx.
 */
export async function updateUserWeeklyPlan(userId, input = {}) {
  const current = await getFitnessData(userId);
  const nextPrefs = { ...current.preferences };
  let nextPlan = (current.plan || []).map((d) => ({
    ...d,
    activities: [...(d.activities || [])],
  }));

  const action = String(input.action || '').trim();
  const day = DAY_ORDER.includes(input.day) ? input.day : null;

  if (action === 'add_exercise') {
    if (!day) {
      return { ok: false, error: 'Please specify a valid day (Mon, Tue, Wed, Thu, Fri, Sat, or Sun).' };
    }
    const ex = EXERCISE_BY_ID[input.exerciseId];
    if (!ex) {
      return { ok: false, error: 'That exercise ID was not found in the FitPlanner library.' };
    }
    const sets = Math.max(1, Math.min(8, Number(input.sets) || 3));
    const reps = input.reps !== undefined ? Math.max(0, Math.min(200, Number(input.reps))) : ex.defaultReps;
    const target = reps > 0 ? `${sets} × ${reps} reps` : ex.recommendation;
    const activity = {
      id: `act-${day.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}`,
      exerciseId: ex.id,
      name: ex.name,
      category: ex.category,
      durationMin: ex.estimatedMinutes,
      sets,
      reps,
      target,
      completed: false,
    };
    nextPlan = nextPlan.map((d) =>
      d.day === day
        ? {
            ...d,
            isRest: false,
            label: d.isRest || d.label === 'Rest & Recovery' ? 'Custom session' : d.label,
            activities: [...d.activities, activity],
          }
        : d,
    );
    if (!nextPrefs.days.includes(day)) {
      nextPrefs.days = [...nextPrefs.days, day].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
    }
    const saved = await saveFitnessData(userId, {
      preferences: nextPrefs,
      plan: nextPlan,
      log: current.log,
      variant: current.variant,
      planSummary: current.planSummary,
    });
    return { ok: true, planUpdated: true, message: `Added ${ex.name} to ${day}.`, plan: formatPlanSummary(saved.plan) };
  }

  if (action === 'remove_exercise') {
    if (!day) {
      return { ok: false, error: 'Please specify a valid day (Mon–Sun) to remove an exercise.' };
    }
    const targetId = String(input.exerciseId || '').trim();
    let removedName = '';
    nextPlan = nextPlan.map((d) => {
      if (d.day !== day) return d;
      const filtered = d.activities.filter((a) => {
        const match =
          a.id === targetId ||
          a.exerciseId === targetId ||
          a.name.toLowerCase() === targetId.toLowerCase();
        if (match && !removedName) {
          removedName = a.name;
          return false;
        }
        return true;
      });
      return {
        ...d,
        activities: filtered,
        isRest: filtered.length === 0,
        label: filtered.length === 0 ? 'Rest & Recovery' : d.label,
      };
    });
    if (!removedName) {
      return { ok: false, error: `Could not find that exercise on ${day}.` };
    }
    const saved = await saveFitnessData(userId, {
      preferences: nextPrefs,
      plan: nextPlan,
      log: current.log,
      variant: current.variant,
      planSummary: current.planSummary,
    });
    return { ok: true, planUpdated: true, message: `Removed ${removedName} from ${day}.`, plan: formatPlanSummary(saved.plan) };
  }

  if (action === 'set_rest_day') {
    if (!day) {
      return { ok: false, error: 'Please specify a valid day (Mon–Sun).' };
    }
    nextPlan = nextPlan.map((d) =>
      d.day === day ? { day, isRest: true, label: 'Rest & Recovery', activities: [] } : d,
    );
    nextPrefs.days = nextPrefs.days.filter((d) => d !== day);
    const saved = await saveFitnessData(userId, {
      preferences: nextPrefs,
      plan: nextPlan,
      log: current.log,
      variant: current.variant,
      planSummary: current.planSummary,
    });
    return { ok: true, planUpdated: true, message: `Set ${day} as a Rest & Recovery day.`, plan: formatPlanSummary(saved.plan) };
  }

  if (action === 'update_preferences') {
    if (input.goal && VALID_GOALS.has(input.goal)) {
      nextPrefs.goal = input.goal;
    }
    if (Array.isArray(input.days)) {
      const validDays = [...new Set(input.days.filter((d) => DAY_ORDER.includes(d)))];
      if (validDays.length > 0) {
        nextPrefs.days = validDays.sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
      }
    }
    if (Array.isArray(input.equipment)) {
      const validEq = [...new Set(input.equipment.filter((e) => VALID_EQUIPMENT.has(e)))];
      if (validEq.length > 0) {
        nextPrefs.equipment = validEq;
      }
    }
    if (Number.isFinite(Number(input.minutesPerSession))) {
      nextPrefs.minutesPerSession = Math.max(15, Math.min(120, Math.round(Number(input.minutesPerSession))));
    }
    nextPlan = buildDefaultPlan(nextPrefs);
    const saved = await saveFitnessData(userId, {
      preferences: nextPrefs,
      plan: nextPlan,
      log: current.log,
      variant: (current.variant || 0) + 1,
      planSummary: current.planSummary,
    });
    return {
      ok: true,
      planUpdated: true,
      message: 'Preferences updated and weekly schedule refreshed.',
      preferences: saved.preferences,
      plan: formatPlanSummary(saved.plan),
    };
  }

  return { ok: false, error: 'Unsupported plan update action.' };
}

/**
 * Log a completed workout entry strictly under the authenticated user's account.
 */
export async function logCompletedWorkoutForUser(userId, input = {}) {
  const current = await getFitnessData(userId);
  const ex = EXERCISE_BY_ID[input.exerciseId];
  const exerciseName = ex ? ex.name : String(input.exerciseName || '').trim().slice(0, 80);
  if (!exerciseName) {
    return { ok: false, error: 'Please specify a valid exercise from the library.' };
  }
  const reps = Math.max(0, Math.min(500, Number(input.reps) || (ex?.defaultReps ?? 0)));
  const durationSeconds = Math.max(
    30,
    Math.min(14400, Number(input.durationSeconds) || (ex?.defaultDurationSec ?? 300)),
  );
  const notes = String(input.notes || 'Logged via FitPlanner AI Assistant').trim().slice(0, 300);
  const date =
    typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date)
      ? input.date
      : todayISO();

  const entry = {
    id: `log-${crypto.randomUUID().slice(0, 10)}`,
    date,
    exerciseId: ex ? ex.id : 'custom',
    exerciseName,
    reps,
    durationSeconds,
    completed: true,
    notes,
    createdAt: new Date().toISOString(),
  };

  await saveFitnessData(userId, {
    preferences: current.preferences,
    plan: current.plan,
    log: [entry, ...(current.log || [])],
    variant: current.variant,
    planSummary: current.planSummary,
  });

  return {
    ok: true,
    planUpdated: true,
    message: `Logged "${exerciseName}" for ${date}.`,
    entry,
  };
}
