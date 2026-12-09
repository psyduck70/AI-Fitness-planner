// ---------------------------------------------------------------------------
// Sample / mock data used while the app runs in Phase 1 (frontend only).
// This is what a fresh user sees so every page has content to interact with.
// ---------------------------------------------------------------------------

import type { LogEntry, Preferences } from '../types';
import { toISODate } from '../utils/date';

/** Preferences a new user starts with. */
export const DEFAULT_PREFERENCES: Preferences = {
  goal: 'general-fitness',
  days: ['Mon', 'Wed', 'Fri'],
  equipment: ['none', 'dumbbells'],
  minutesPerSession: 40,
};

/** ISO date `n` days before today. */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
}

/**
 * A realistic two-week workout history so the Progress page has data on first
 * load. Ids reference exercises in the mock library.
 */
export const SAMPLE_LOG: LogEntry[] = [
  { date: daysAgo(13), exerciseId: 'ex-brisk-walk', exerciseName: 'Brisk Walk', reps: 0, durationSeconds: 1500, completed: true, notes: 'Easy warm-up pace.' },
  { date: daysAgo(13), exerciseId: 'ex-bodyweight-squat', exerciseName: 'Bodyweight Squat', reps: 36, durationSeconds: 400, completed: true, notes: '' },
  { date: daysAgo(11), exerciseId: 'ex-jumping-jacks', exerciseName: 'Jumping Jacks', reps: 90, durationSeconds: 300, completed: true, notes: '' },
  { date: daysAgo(11), exerciseId: 'ex-plank', exerciseName: 'Forearm Plank', reps: 0, durationSeconds: 360, completed: true, notes: '3 rounds.' },
  { date: daysAgo(9), exerciseId: 'ex-dumbbell-row', exerciseName: 'Dumbbell Row', reps: 30, durationSeconds: 540, completed: true, notes: '' },
  { date: daysAgo(9), exerciseId: 'ex-dead-bug', exerciseName: 'Dead Bug', reps: 30, durationSeconds: 360, completed: true, notes: '' },
  { date: daysAgo(6), exerciseId: 'ex-lunge', exerciseName: 'Alternating Lunge', reps: 30, durationSeconds: 540, completed: true, notes: 'Legs felt strong.' },
  { date: daysAgo(6), exerciseId: 'ex-hamstring-stretch', exerciseName: 'Seated Hamstring Stretch', reps: 0, durationSeconds: 240, completed: true, notes: '' },
  { date: daysAgo(4), exerciseId: 'ex-jog-in-place', exerciseName: 'Jog in Place', reps: 0, durationSeconds: 360, completed: true, notes: '' },
  { date: daysAgo(4), exerciseId: 'ex-knee-pushup', exerciseName: 'Knee Push-up', reps: 24, durationSeconds: 360, completed: false, notes: 'Stopped early, shoulder tight.' },
  { date: daysAgo(2), exerciseId: 'ex-bodyweight-squat', exerciseName: 'Bodyweight Squat', reps: 36, durationSeconds: 400, completed: true, notes: '' },
  { date: daysAgo(2), exerciseId: 'ex-plank', exerciseName: 'Forearm Plank', reps: 0, durationSeconds: 300, completed: true, notes: '' },
  { date: daysAgo(1), exerciseId: 'ex-brisk-walk', exerciseName: 'Brisk Walk', reps: 0, durationSeconds: 1800, completed: true, notes: 'Longer walk outside.' },
  { date: daysAgo(1), exerciseId: 'ex-cat-cow', exerciseName: 'Cat-Cow Stretch', reps: 10, durationSeconds: 180, completed: true, notes: '' },
].map((entry, i) => ({
  ...entry,
  id: `log-sample-${i}`,
  createdAt: new Date(entry.date + 'T08:00:00').toISOString(),
}));
