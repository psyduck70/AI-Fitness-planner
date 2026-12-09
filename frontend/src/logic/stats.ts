// ---------------------------------------------------------------------------
// Progress statistics derived from the workout log.
//
// Everything here is computed from real recorded data (the log). Nothing is
// fabricated: if the user has not logged anything, the numbers are simply 0.
// ---------------------------------------------------------------------------

import type { LogEntry, PlanDay } from '../types';
import { currentWeekDates, lastNDates, toISODate } from '../utils/date';

export interface LogSummary {
  totalEntries: number;
  completedEntries: number;
  totalSeconds: number;
  totalReps: number;
  /** Percentage of logged entries that are marked completed (0-100). */
  completionRate: number;
  /** Distinct days that have at least one completed entry. */
  activeDays: number;
  /** Consecutive days (ending today or yesterday) with a completed entry. */
  streak: number;
  /** Average session length in seconds per active day. */
  avgSecondsPerActiveDay: number;
}

/** One bucket for the bar charts. */
export interface SeriesPoint {
  label: string;
  iso: string;
  completed: number;
  seconds: number;
}

/** Distinct dates present in a log (using completed entries only). */
function completedDates(log: LogEntry[]): Set<string> {
  return new Set(log.filter((e) => e.completed).map((e) => e.date));
}

/** Consecutive-day streak ending today or yesterday. */
export function currentStreak(log: LogEntry[]): number {
  const dates = completedDates(log);
  if (dates.size === 0) return 0;

  const today = new Date();
  let streak = 0;
  // Allow the streak to be "alive" if the user logged yesterday but not yet today.
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!dates.has(toISODate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(toISODate(cursor))) return 0;
  }
  while (dates.has(toISODate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Overall summary used by the Progress page header cards. */
export function summarize(log: LogEntry[]): LogSummary {
  const completed = log.filter((e) => e.completed);
  const totalSeconds = completed.reduce((s, e) => s + e.durationSeconds, 0);
  const totalReps = completed.reduce((s, e) => s + e.reps, 0);
  const activeDays = completedDates(log).size;

  return {
    totalEntries: log.length,
    completedEntries: completed.length,
    totalSeconds,
    totalReps,
    completionRate: log.length === 0 ? 0 : Math.round((completed.length / log.length) * 100),
    activeDays,
    streak: currentStreak(log),
    avgSecondsPerActiveDay: activeDays === 0 ? 0 : Math.round(totalSeconds / activeDays),
  };
}

/** Daily series for the last `n` days (oldest first), for charting. */
export function dailySeries(log: LogEntry[], n: number): SeriesPoint[] {
  const dates = lastNDates(n);
  return dates.map((iso) => {
    const entries = log.filter((e) => e.date === iso && e.completed);
    return {
      iso,
      label: new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short' }),
      completed: entries.length,
      seconds: entries.reduce((s, e) => s + e.durationSeconds, 0),
    };
  });
}

/** Weekly series (Mon..Sun buckets) for the last `weeks` weeks. */
export function weeklySeries(log: LogEntry[], weeks: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  const now = new Date();
  for (let w = weeks - 1; w >= 0; w--) {
    const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - w * 7);
    const day = ref.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(ref);
    monday.setDate(ref.getDate() + diff);

    let completed = 0;
    let seconds = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const iso = toISODate(d);
      const entries = log.filter((e) => e.date === iso && e.completed);
      completed += entries.length;
      seconds += entries.reduce((s, e) => s + e.durationSeconds, 0);
    }
    out.push({
      iso: toISODate(monday),
      label: w === 0 ? 'This week' : `${w}w ago`,
      completed,
      seconds,
    });
  }
  return out;
}

/**
 * Weekly consistency = share of the plan's training days (this week) that have
 * at least one completed log entry.
 */
export function weeklyConsistency(plan: PlanDay[], log: LogEntry[]): number {
  const trainingDays = plan.filter((d) => !d.isRest);
  if (trainingDays.length === 0) return 0;

  const weekDates = currentWeekDates();
  const dayIndex: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const loggedDates = completedDates(log);

  const hit = trainingDays.filter((d) => loggedDates.has(weekDates[dayIndex[d.day]])).length;
  return Math.round((hit / trainingDays.length) * 100);
}

/** Planned vs completed comparison for the current week. */
export function plannedVsCompleted(plan: PlanDay[], log: LogEntry[]) {
  const weekDates = currentWeekDates();
  const weekSet = new Set(weekDates);
  const trainingDays = plan.filter((d) => !d.isRest);

  const completedThisWeek = new Set(
    log.filter((e) => e.completed && weekSet.has(e.date)).map((e) => e.date),
  );

  return {
    plannedSessions: trainingDays.length,
    plannedActivities: plan.reduce((s, d) => s + d.activities.length, 0),
    completedSessions: completedThisWeek.size,
    completedEntries: log.filter((e) => e.completed && weekSet.has(e.date)).length,
  };
}
