// ---------------------------------------------------------------------------
// Global application store (Phase 1).
//
// Holds preferences, the weekly plan and the workout log, and persists them to
// localStorage so the app feels like a real product across refreshes.
//
// IMPORTANT: This is the single boundary between the UI and "data access".
// In Phase 2 the internals of these functions will be swapped for REST calls to
// the backend, while the component code that consumes `useApp()` stays the same.
// ---------------------------------------------------------------------------

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  DayOfWeek,
  Exercise,
  LogEntry,
  PlanActivity,
  PlanDay,
  Preferences,
  Toast,
} from '../types';
import { EXERCISES } from '../data/exercises';
import { DEFAULT_PREFERENCES, SAMPLE_LOG } from '../data/mockData';
import { generatePlan, toActivity } from '../logic/planner';
import { todayISO } from '../utils/date';
import { uid } from '../utils/id';

const STORAGE_KEY = 'fitness-planner:v1';

/** Shape persisted to localStorage. */
interface PersistedState {
  preferences: Preferences;
  plan: PlanDay[];
  log: LogEntry[];
  variant: number;
}

interface AppContextValue {
  // ---- state ----
  preferences: Preferences;
  plan: PlanDay[];
  log: LogEntry[];
  toasts: Toast[];
  /** True when preferences changed but the plan has not been regenerated yet. */
  planOutdated: boolean;

  // ---- preferences ----
  setGoal: (goal: Preferences['goal']) => void;
  toggleDay: (day: DayOfWeek) => void;
  toggleEquipment: (equipment: Preferences['equipment'][number]) => void;
  setMinutes: (minutes: number) => void;
  regeneratePlan: () => void;

  // ---- plan editing ----
  addExerciseToPlan: (day: DayOfWeek, exercise: Exercise) => void;
  removeActivity: (day: DayOfWeek, activityId: string) => void;
  updateActivity: (day: DayOfWeek, activityId: string, patch: Partial<PlanActivity>) => void;
  moveActivity: (from: DayOfWeek, to: DayOfWeek, activityId: string) => void;
  toggleActivityComplete: (day: DayOfWeek, activityId: string) => void;

  // ---- workout log ----
  addLog: (entry: Omit<LogEntry, 'id' | 'createdAt'>) => void;
  updateLog: (id: string, patch: Partial<LogEntry>) => void;
  deleteLog: (id: string) => void;
  clearLog: () => void;

  // ---- data utilities ----
  resetToSample: () => void;
  clearAll: () => void;

  // ---- toasts ----
  pushToast: (type: Toast['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

/** Read persisted state, falling back to a ready-to-use sample workspace. */
function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed.preferences && parsed.plan && parsed.log) return parsed;
    }
  } catch {
    // Corrupted storage -> fall through to defaults.
  }
  const preferences = { ...DEFAULT_PREFERENCES };
  return {
    preferences,
    plan: generatePlan(preferences, EXERCISES),
    log: SAMPLE_LOG,
    variant: 0,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Persist on every change.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage may be unavailable (private mode); the app still works in memory.
    }
  }, [state]);

  // ------------------------------ toasts --------------------------------
  const pushToast = useCallback((type: Toast['type'], message: string) => {
    const toast: Toast = { id: uid('toast'), type, message };
    setToasts((prev) => [...prev, toast]);
    // Auto-dismiss after 3.2s.
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // --------------------------- preferences ------------------------------
  // Any preference change regenerates the plan so rest days and equipment
  // always stay in sync (this is the "automatic weekly planner" behaviour).
  const setGoal = useCallback(
    (goal: Preferences['goal']) => {
      setState((prev) => {
        const next = { ...prev.preferences, goal };
        return { ...prev, preferences: next, plan: generatePlan(next, EXERCISES, prev.variant) };
      });
      pushToast('success', 'Goal updated — schedule refreshed.');
    },
    [pushToast],
  );

  const toggleDay = useCallback(
    (day: DayOfWeek) => {
      setState((prev) => {
        const has = prev.preferences.days.includes(day);
        const days = has
          ? prev.preferences.days.filter((d) => d !== day)
          : [...prev.preferences.days, day];
        // Keep days in week order for readability.
        const order: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        days.sort((a, b) => order.indexOf(a) - order.indexOf(b));
        const next = { ...prev.preferences, days };
        return { ...prev, preferences: next, plan: generatePlan(next, EXERCISES, prev.variant) };
      });
    },
    [],
  );

  const toggleEquipment = useCallback((equipment: Preferences['equipment'][number]) => {
    setState((prev) => {
      const has = prev.preferences.equipment.includes(equipment);
      let next = has
        ? prev.preferences.equipment.filter((e) => e !== equipment)
        : [...prev.preferences.equipment, equipment];
      // Never leave the user with zero equipment options.
      if (next.length === 0) next = ['none'];
      const prefs = { ...prev.preferences, equipment: next };
      return { ...prev, preferences: prefs, plan: generatePlan(prefs, EXERCISES, prev.variant) };
    });
  }, []);

  const setMinutes = useCallback((minutes: number) => {
    setState((prev) => {
      const prefs = { ...prev.preferences, minutesPerSession: minutes };
      return { ...prev, preferences: prefs, plan: generatePlan(prefs, EXERCISES, prev.variant) };
    });
  }, []);

  const regeneratePlan = useCallback(() => {
    setState((prev) => {
      const variant = prev.variant + 1;
      return {
        ...prev,
        variant,
        plan: generatePlan(prev.preferences, EXERCISES, variant),
      };
    });
    pushToast('success', 'New weekly plan generated.');
  }, [pushToast]);

  // --------------------------- plan editing -----------------------------
  const mutateDay = useCallback(
    (day: DayOfWeek, fn: (d: PlanDay) => PlanDay) => {
      setState((prev) => ({
        ...prev,
        plan: prev.plan.map((d) => (d.day === day ? fn(d) : d)),
      }));
    },
    [],
  );

  const addExerciseToPlan = useCallback(
    (day: DayOfWeek, exercise: Exercise) => {
      mutateDay(day, (d) => {
        const activity = toActivity(exercise, state.preferences.goal, exercise.estimatedMinutes);
        return {
          ...d,
          isRest: false,
          label: d.label === 'Rest & Recovery' ? 'Custom session' : d.label,
          activities: [...d.activities, activity],
        };
      });
      pushToast('success', `“${exercise.name}” added to ${day}.`);
    },
    [mutateDay, pushToast, state.preferences.goal],
  );

  const removeActivity = useCallback(
    (day: DayOfWeek, activityId: string) => {
      mutateDay(day, (d) => {
        const activities = d.activities.filter((a) => a.id !== activityId);
        return {
          ...d,
          activities,
          // Turn the day back into a rest day if nothing is left.
          isRest: activities.length === 0,
          label: activities.length === 0 ? 'Rest & Recovery' : d.label,
        };
      });
      pushToast('info', 'Activity removed from your plan.');
    },
    [mutateDay, pushToast],
  );

  const updateActivity = useCallback(
    (day: DayOfWeek, activityId: string, patch: Partial<PlanActivity>) => {
      mutateDay(day, (d) => ({
        ...d,
        activities: d.activities.map((a) => (a.id === activityId ? { ...a, ...patch } : a)),
      }));
    },
    [mutateDay],
  );

  const moveActivity = useCallback(
    (from: DayOfWeek, to: DayOfWeek, activityId: string) => {
      if (from === to) return;
      setState((prev) => {
        const fromDay = prev.plan.find((d) => d.day === from);
        const activity = fromDay?.activities.find((a) => a.id === activityId);
        if (!activity) return prev;

        return {
          ...prev,
          plan: prev.plan.map((d) => {
            if (d.day === from) {
              const activities = d.activities.filter((a) => a.id !== activityId);
              return {
                ...d,
                activities,
                isRest: activities.length === 0,
                label: activities.length === 0 ? 'Rest & Recovery' : d.label,
              };
            }
            if (d.day === to) {
              return {
                ...d,
                isRest: false,
                label: d.label === 'Rest & Recovery' ? 'Custom session' : d.label,
                activities: [...d.activities, activity],
              };
            }
            return d;
          }),
        };
      });
      pushToast('success', `Moved to ${to}.`);
    },
    [pushToast],
  );

  const toggleActivityComplete = useCallback(
    (day: DayOfWeek, activityId: string) => {
      setState((prev) => {
        const target = prev.plan.find((d) => d.day === day)?.activities.find((a) => a.id === activityId);
        if (!target) return prev;

        const nowComplete = !target.completed;
        const plan = prev.plan.map((d) =>
          d.day === day
            ? { ...d, activities: d.activities.map((a) => (a.id === activityId ? { ...a, completed: nowComplete } : a)) }
            : d,
        );

        let log = prev.log;
        if (nowComplete) {
          // Auto-record the completion in the workout log.
          const alreadyLogged = prev.log.some(
            (e) => e.date === todayISO() && e.exerciseId === target.exerciseId && e.notes === 'From plan',
          );
          if (!alreadyLogged) {
            log = [
              {
                id: uid('log'),
                date: todayISO(),
                exerciseId: target.exerciseId,
                exerciseName: target.name,
                reps: target.reps,
                durationSeconds: target.durationMin * 60,
                completed: true,
                notes: 'From plan',
                createdAt: new Date().toISOString(),
              },
              ...prev.log,
            ];
          }
        } else {
          // Remove the matching auto-created entry.
          log = prev.log.filter(
            (e) => !(e.date === todayISO() && e.exerciseId === target.exerciseId && e.notes === 'From plan'),
          );
        }

        return { ...prev, plan, log };
      });
    },
    [],
  );

  // ---------------------------- workout log -----------------------------
  const addLog = useCallback(
    (entry: Omit<LogEntry, 'id' | 'createdAt'>) => {
      setState((prev) => ({
        ...prev,
        log: [
          { ...entry, id: uid('log'), createdAt: new Date().toISOString() },
          ...prev.log,
        ],
      }));
      pushToast('success', 'Workout record saved.');
    },
    [pushToast],
  );

  const updateLog = useCallback(
    (id: string, patch: Partial<LogEntry>) => {
      setState((prev) => ({
        ...prev,
        log: prev.log.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
      pushToast('success', 'Workout record updated.');
    },
    [pushToast],
  );

  const deleteLog = useCallback(
    (id: string) => {
      setState((prev) => ({ ...prev, log: prev.log.filter((e) => e.id !== id) }));
      pushToast('info', 'Workout record deleted.');
    },
    [pushToast],
  );

  const clearLog = useCallback(() => {
    setState((prev) => ({ ...prev, log: [] }));
    pushToast('info', 'Workout history cleared.');
  }, [pushToast]);

  // -------------------------- data utilities ----------------------------
  const resetToSample = useCallback(() => {
    const preferences = { ...DEFAULT_PREFERENCES };
    setState({
      preferences,
      plan: generatePlan(preferences, EXERCISES),
      log: SAMPLE_LOG,
      variant: 0,
    });
    pushToast('success', 'Sample data restored.');
  }, [pushToast]);

  const clearAll = useCallback(() => {
    const preferences: Preferences = {
      goal: 'general-fitness',
      days: ['Mon', 'Wed', 'Fri'],
      equipment: ['none'],
      minutesPerSession: 30,
    };
    setState({
      preferences,
      plan: generatePlan(preferences, EXERCISES),
      log: [],
      variant: 0,
    });
    pushToast('info', 'All data cleared. Start fresh!');
  }, [pushToast]);

  // `planOutdated` is intentionally always false because preference changes
  // regenerate immediately; kept for future backend-driven flows.
  const value = useMemo<AppContextValue>(
    () => ({
      preferences: state.preferences,
      plan: state.plan,
      log: state.log,
      toasts,
      planOutdated: false,
      setGoal,
      toggleDay,
      toggleEquipment,
      setMinutes,
      regeneratePlan,
      addExerciseToPlan,
      removeActivity,
      updateActivity,
      moveActivity,
      toggleActivityComplete,
      addLog,
      updateLog,
      deleteLog,
      clearLog,
      resetToSample,
      clearAll,
      pushToast,
      dismissToast,
    }),
    [
      state,
      toasts,
      setGoal,
      toggleDay,
      toggleEquipment,
      setMinutes,
      regeneratePlan,
      addExerciseToPlan,
      removeActivity,
      updateActivity,
      moveActivity,
      toggleActivityComplete,
      addLog,
      updateLog,
      deleteLog,
      clearLog,
      resetToSample,
      clearAll,
      pushToast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Access the global store. Throws if used outside <AppProvider>. */
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
