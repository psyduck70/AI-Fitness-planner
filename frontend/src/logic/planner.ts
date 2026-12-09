// ---------------------------------------------------------------------------
// Plan generator.
//
// This is the Phase 1 (offline) implementation of the "AI-assisted weekly
// planner". It uses a transparent, rule-based scoring model so the frontend is
// fully usable with mock data. In Phase 3 the exact same input/output contract
// is served by the backend AI endpoint, so the UI does not need to change.
// ---------------------------------------------------------------------------

import type {
  Category,
  Equipment,
  Exercise,
  Goal,
  PlanActivity,
  PlanDay,
  Preferences,
} from '../types';
import { DAY_ORDER } from '../utils/date';
import { uid } from '../utils/id';

/** Baseline number of sets per goal (kept beginner-friendly). */
const SETS_BY_GOAL: Record<Goal, number> = {
  'weight-loss': 3,
  'muscle-building': 4,
  'general-fitness': 3,
  flexibility: 2,
  endurance: 2,
};

/** Relative preference for each category, by goal. Higher = more likely. */
const CATEGORY_PREF: Record<Goal, Record<Category, number>> = {
  'weight-loss': { Cardio: 5, Core: 2, Strength: 2, Flexibility: 1 },
  'muscle-building': { Strength: 6, Core: 2, Cardio: 1, Flexibility: 1 },
  'general-fitness': { Cardio: 3, Strength: 3, Core: 2, Flexibility: 2 },
  flexibility: { Flexibility: 6, Core: 2, Cardio: 1, Strength: 1 },
  endurance: { Cardio: 6, Core: 2, Strength: 1, Flexibility: 1 },
};

/** Does the user own the equipment required by this exercise? */
export function equipmentMatches(exercise: Exercise, owned: Equipment[]): boolean {
  if (exercise.equipment === 'none') return true;
  if (owned.includes(exercise.equipment)) return true;
  return (exercise.equipmentAlt ?? []).some((eq) => owned.includes(eq));
}

/** Filter the library down to exercises the user can actually perform. */
export function availableExercises(library: Exercise[], owned: Equipment[]): Exercise[] {
  return library.filter((ex) => equipmentMatches(ex, owned));
}

/** Turn a library exercise into a scheduled plan activity. */
export function toActivity(exercise: Exercise, goal: Goal, durationMin: number): PlanActivity {
  const sets = SETS_BY_GOAL[goal];
  const reps = exercise.defaultReps;
  const target = reps > 0 ? `${sets} × ${reps} reps` : exercise.recommendation;
  return {
    id: uid('act'),
    exerciseId: exercise.id,
    name: exercise.name,
    category: exercise.category,
    durationMin,
    sets,
    reps,
    target,
    completed: false,
  };
}

/**
 * Deterministic pseudo-random shuffle so the same day index always yields the
 * same variety (a real shuffle would be provided by the AI in Phase 3).
 */
function rotate<T>(items: T[], offset: number): T[] {
  if (items.length === 0) return items;
  const n = offset % items.length;
  return [...items.slice(n), ...items.slice(0, n)];
}

/**
 * Build the full weekly schedule.
 *
 * Rules:
 *  - Days the user selected become training days, the rest become rest days.
 *  - Training sessions mix categories according to the goal.
 *  - Session length is scaled toward the user's `minutesPerSession`.
 */
export function generatePlan(
  preferences: Preferences,
  library: Exercise[],
  variant = 0,
): PlanDay[] {
  const { goal, days, equipment, minutesPerSession } = preferences;

  // 1. Work out how many exercises to schedule per session.
  const base = Math.round(minutesPerSession / 12);
  const perSession = Math.min(6, Math.max(3, base));

  // 2. Build a goal-weighted candidate pool, best matches first.
  const pool = availableExercises(library, equipment)
    .map((ex) => {
      const goalBonus = ex.goals.length === 0 || ex.goals.includes(goal) ? 3 : 0;
      return { ex, score: CATEGORY_PREF[goal][ex.category] + goalBonus };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.ex);

  // Keep only strong matches for variety, then rotate per day.
  const candidatePool = pool.slice(0, Math.max(perSession * 2, perSession + 3));

  // 3. Return one PlanDay per weekday, in Mon..Sun order.
  return DAY_ORDER.map((day, dayIndex) => {
    const isTrainingDay = days.includes(day);

    if (!isTrainingDay) {
      return {
        day,
        isRest: true,
        label: 'Rest & Recovery',
        activities: [],
      } satisfies PlanDay;
    }

    const rotated = rotate(candidatePool, (dayIndex + variant) * perSession);
    const chosen = rotated.slice(0, perSession);

    // Scale each activity so the session roughly matches the requested time.
    const rawTotal = chosen.reduce((sum, ex) => sum + ex.estimatedMinutes, 0) || 1;
    const scale = minutesPerSession / rawTotal;

    const activities = chosen.map((ex) =>
      toActivity(ex, goal, Math.max(5, Math.round(ex.estimatedMinutes * scale))),
    );

    return {
      day,
      isRest: false,
      label: `${perSession} exercises`,
      activities,
    } satisfies PlanDay;
  });
}

/** Total planned minutes for a single day. */
export function dayMinutes(day: PlanDay): number {
  return day.activities.reduce((sum, a) => sum + a.durationMin, 0);
}

/** Total planned activities across the whole plan. */
export function planExerciseCount(plan: PlanDay[]): number {
  return plan.reduce((sum, d) => sum + d.activities.length, 0);
}
