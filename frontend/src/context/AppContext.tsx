// ---------------------------------------------------------------------------
// Global application store connected to backend per-user persistence.
//
// When an authenticated user is active, preferences, weekly plan, and workout
// logs are loaded from and saved to `/api/fitness` strictly under that user's
// ID. When signed out, state clears immediately so no user ever sees another's
// records.
// ---------------------------------------------------------------------------

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
import { generateAiPlan, getFitnessData, saveFitnessData } from '../api/client';
import { syncFitnessStateToFirestore } from '../services/firestoreSync';
import { useOptionalAuth } from './AuthContext';
import { EXERCISES } from '../data/exercises';
import { DEFAULT_PREFERENCES, SAMPLE_LOG } from '../data/mockData';
import { generatePlan, toActivity } from '../logic/planner';
import { todayISO } from '../utils/date';
import { uid } from '../utils/id';

interface PersistedState {
  preferences: Preferences;
  plan: PlanDay[];
  log: LogEntry[];
  variant: number;
  planSummary: string;
}

interface AppContextValue {
  // ---- state ----
  preferences: Preferences;
  plan: PlanDay[];
  log: LogEntry[];
  planSummary: string;
  toasts: Toast[];
  loadingFitness: boolean;
  generatingPlan: boolean;
  /** True when preferences changed but the plan has not been regenerated yet. */
  planOutdated: boolean;

  // ---- preferences ----
  setGoal: (goal: Preferences['goal']) => void;
  toggleDay: (day: DayOfWeek) => void;
  toggleEquipment: (equipment: Preferences['equipment'][number]) => void;
  setMinutes: (minutes: number) => void;
  regeneratePlan: () => Promise<void>;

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
  reloadFitnessData: () => Promise<void>;

  // ---- toasts ----
  pushToast: (type: Toast['type'], message: string) => void;
  dismissToast: (id: string) => void;

  // ---- AI assistant drawer ----
  chatbotOpen: boolean;
  setChatbotOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function createEmptyState(): PersistedState {
  const preferences = { ...DEFAULT_PREFERENCES };
  return {
    preferences,
    plan: generatePlan(preferences, EXERCISES),
    log: [],
    variant: 0,
    planSummary: '',
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const authUserId = auth?.user?.id ?? null;

  const [state, setState] = useState<PersistedState>(createEmptyState);
  const [loadingFitness, setLoadingFitness] = useState(false);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [chatbotOpen, setChatbotOpen] = useState(false);

  // Track whether current state is hydrated from the backend for authUserId,
  // and serialize persistence calls so rapid clicks never overwrite newer state.
  const hydratedUserRef = useRef<string | null>(null);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;

  const authUser = auth?.user ?? null;
  const firebaseReady = auth?.firebaseReady ?? false;
  const firebaseUser = auth?.firebaseUser ?? null;

  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const firebaseReadyRef = useRef(firebaseReady);
  firebaseReadyRef.current = firebaseReady;
  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const onboardingRef = useRef<Awaited<ReturnType<typeof getFitnessData>>['onboardingProfile']>(null);
  const lastInitialSyncKeyRef = useRef<string | null>(null);

  const persistToBackend = useCallback(
    (nextState: PersistedState, userId: string | null) => {
      if (!userId || hydratedUserRef.current !== userId) return;
      saveChainRef.current = saveChainRef.current
        .then(async () => {
          if (hydratedUserRef.current !== userId) return;
          await saveFitnessData({
            preferences: nextState.preferences,
            plan: nextState.plan,
            log: nextState.log,
            variant: nextState.variant,
            planSummary: nextState.planSummary,
          });
          const activeAuthUser = authUserRef.current;
          if (firebaseReadyRef.current && firebaseUserRef.current && activeAuthUser) {
            await syncFitnessStateToFirestore({
              appUser: activeAuthUser,
              preferences: nextState.preferences,
              plan: nextState.plan,
              log: nextState.log,
              variant: nextState.variant,
              planSummary: nextState.planSummary,
            }).catch(() => {
              // Structured diagnostics are logged by handleFirestoreError.
            });
          }
        })
        .catch(() => {
          // Keep UI responsive; transient errors can be retried on next mutation.
        });
    },
    [],
  );

  const updateState = useCallback(
    (updater: PersistedState | ((prev: PersistedState) => PersistedState)) => {
      setState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        persistToBackend(next, authUserId);
        return next;
      });
    },
    [authUserId, persistToBackend],
  );

  const reloadFitnessData = useCallback(async () => {
    if (!authUserId) {
      hydratedUserRef.current = null;
      onboardingRef.current = null;
      lastInitialSyncKeyRef.current = null;
      setState(createEmptyState());
      return;
    }

    setLoadingFitness(true);
    try {
      const data = await getFitnessData();
      hydratedUserRef.current = authUserId;
      onboardingRef.current = data.onboardingProfile ?? null;
      lastInitialSyncKeyRef.current = null;
      setState({
        preferences: data.preferences,
        plan: data.plan,
        log: data.log,
        variant: data.variant ?? 0,
        planSummary: data.planSummary ?? '',
      });
    } catch {
      hydratedUserRef.current = authUserId;
    } finally {
      setLoadingFitness(false);
    }
  }, [authUserId]);

  useEffect(() => {
    if (!auth) return;
    if (!authUserId) {
      hydratedUserRef.current = null;
      onboardingRef.current = null;
      lastInitialSyncKeyRef.current = null;
      setState(createEmptyState());
      setLoadingFitness(false);
      return;
    }
    void reloadFitnessData();
  }, [auth, authUserId, reloadFitnessData]);

  // Sync hydrated state to Firestore once per auth/onboarding state when Firebase Auth is ready.
  useEffect(() => {
    if (!authUser || !firebaseReady || !firebaseUser) return;
    if (hydratedUserRef.current !== authUser.id || loadingFitness) return;

    const syncKey = `${authUser.id}:${firebaseUser.uid}:${authUser.onboardingCompleted}`;
    if (lastInitialSyncKeyRef.current === syncKey) return;
    lastInitialSyncKeyRef.current = syncKey;

    const snapshot = stateRef.current;
    void syncFitnessStateToFirestore({
      appUser: authUser,
      onboarding: onboardingRef.current,
      preferences: snapshot.preferences,
      plan: snapshot.plan,
      log: snapshot.log,
      variant: snapshot.variant,
      planSummary: snapshot.planSummary,
    }).catch(() => {
      // Non-blocking sync; structured errors logged by handleFirestoreError.
    });
  }, [authUser, firebaseReady, firebaseUser, loadingFitness]);

  // ------------------------------ toasts --------------------------------
  const pushToast = useCallback((type: Toast['type'], message: string) => {
    const toast: Toast = { id: uid('toast'), type, message };
    setToasts((prev) => [...prev, toast]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // --------------------------- preferences ------------------------------
  const setGoal = useCallback(
    (goal: Preferences['goal']) => {
      updateState((prev) => {
        const next = { ...prev.preferences, goal };
        return { ...prev, preferences: next, plan: generatePlan(next, EXERCISES, prev.variant) };
      });
      pushToast('success', 'Goal updated — schedule refreshed.');
    },
    [pushToast, updateState],
  );

  const toggleDay = useCallback(
    (day: DayOfWeek) => {
      updateState((prev) => {
        const has = prev.preferences.days.includes(day);
        const days = has
          ? prev.preferences.days.filter((d) => d !== day)
          : [...prev.preferences.days, day];
        const order: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        days.sort((a, b) => order.indexOf(a) - order.indexOf(b));
        const next = { ...prev.preferences, days };
        return { ...prev, preferences: next, plan: generatePlan(next, EXERCISES, prev.variant) };
      });
    },
    [updateState],
  );

  const toggleEquipment = useCallback(
    (equipment: Preferences['equipment'][number]) => {
      updateState((prev) => {
        const has = prev.preferences.equipment.includes(equipment);
        let next = has
          ? prev.preferences.equipment.filter((e) => e !== equipment)
          : [...prev.preferences.equipment, equipment];
        if (next.length === 0) next = ['none'];
        const prefs = { ...prev.preferences, equipment: next };
        return { ...prev, preferences: prefs, plan: generatePlan(prefs, EXERCISES, prev.variant) };
      });
    },
    [updateState],
  );

  const setMinutes = useCallback(
    (minutes: number) => {
      updateState((prev) => {
        const prefs = { ...prev.preferences, minutesPerSession: minutes };
        return { ...prev, preferences: prefs, plan: generatePlan(prefs, EXERCISES, prev.variant) };
      });
    },
    [updateState],
  );

  const regeneratePlan = useCallback(async () => {
    if (!authUserId) {
      updateState((prev) => {
        const variant = prev.variant + 1;
        return {
          ...prev,
          variant,
          plan: generatePlan(prev.preferences, EXERCISES, variant),
        };
      });
      pushToast('success', 'New weekly plan generated.');
      return;
    }

    setGeneratingPlan(true);
    try {
      // Wait for any queued preference saves so backend reads/overrides cleanly.
      await saveChainRef.current;
      const generated = await generateAiPlan(stateRef.current.preferences);
      setState((prev) => ({
        ...prev,
        preferences: generated.preferences,
        plan: generated.plan,
        variant: generated.variant ?? prev.variant + 1,
        planSummary: generated.planSummary ?? prev.planSummary,
      }));
      pushToast('success', 'New personalized AI plan generated.');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate your AI workout plan right now.';
      pushToast('error', message);
    } finally {
      setGeneratingPlan(false);
    }
  }, [authUserId, pushToast, updateState]);

  // --------------------------- plan editing -----------------------------
  const mutateDay = useCallback(
    (day: DayOfWeek, fn: (d: PlanDay) => PlanDay) => {
      updateState((prev) => ({
        ...prev,
        plan: prev.plan.map((d) => (d.day === day ? fn(d) : d)),
      }));
    },
    [updateState],
  );

  const addExerciseToPlan = useCallback(
    (day: DayOfWeek, exercise: Exercise) => {
      updateState((prev) => {
        const activity = toActivity(exercise, prev.preferences.goal, exercise.estimatedMinutes);
        return {
          ...prev,
          plan: prev.plan.map((d) =>
            d.day === day
              ? {
                  ...d,
                  isRest: false,
                  label: d.label === 'Rest & Recovery' ? 'Custom session' : d.label,
                  activities: [...d.activities, activity],
                }
              : d,
          ),
        };
      });
      pushToast('success', `“${exercise.name}” added to ${day}.`);
    },
    [pushToast, updateState],
  );

  const removeActivity = useCallback(
    (day: DayOfWeek, activityId: string) => {
      mutateDay(day, (d) => {
        const activities = d.activities.filter((a) => a.id !== activityId);
        return {
          ...d,
          activities,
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
      updateState((prev) => {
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
    [pushToast, updateState],
  );

  const toggleActivityComplete = useCallback(
    (day: DayOfWeek, activityId: string) => {
      updateState((prev) => {
        const target = prev.plan
          .find((d) => d.day === day)
          ?.activities.find((a) => a.id === activityId);
        if (!target) return prev;

        const nowComplete = !target.completed;
        const plan = prev.plan.map((d) =>
          d.day === day
            ? {
                ...d,
                activities: d.activities.map((a) =>
                  a.id === activityId ? { ...a, completed: nowComplete } : a,
                ),
              }
            : d,
        );

        let log = prev.log;
        if (nowComplete) {
          const alreadyLogged = prev.log.some(
            (e) =>
              e.date === todayISO() &&
              e.exerciseId === target.exerciseId &&
              e.notes === 'From plan',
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
          log = prev.log.filter(
            (e) =>
              !(
                e.date === todayISO() &&
                e.exerciseId === target.exerciseId &&
                e.notes === 'From plan'
              ),
          );
        }

        return { ...prev, plan, log };
      });
    },
    [updateState],
  );

  // ---------------------------- workout log -----------------------------
  const addLog = useCallback(
    (entry: Omit<LogEntry, 'id' | 'createdAt'>) => {
      updateState((prev) => ({
        ...prev,
        log: [
          { ...entry, id: uid('log'), createdAt: new Date().toISOString() },
          ...prev.log,
        ],
      }));
      pushToast('success', 'Workout record saved.');
    },
    [pushToast, updateState],
  );

  const updateLog = useCallback(
    (id: string, patch: Partial<LogEntry>) => {
      updateState((prev) => ({
        ...prev,
        log: prev.log.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
      pushToast('success', 'Workout record updated.');
    },
    [pushToast, updateState],
  );

  const deleteLog = useCallback(
    (id: string) => {
      updateState((prev) => ({ ...prev, log: prev.log.filter((e) => e.id !== id) }));
      pushToast('info', 'Workout record deleted.');
    },
    [pushToast, updateState],
  );

  const clearLog = useCallback(() => {
    updateState((prev) => ({ ...prev, log: [] }));
    pushToast('info', 'Workout history cleared.');
  }, [pushToast, updateState]);

  // -------------------------- data utilities ----------------------------
  const resetToSample = useCallback(() => {
    const preferences = { ...DEFAULT_PREFERENCES };
    updateState({
      preferences,
      plan: generatePlan(preferences, EXERCISES),
      log: SAMPLE_LOG,
      variant: 0,
      planSummary: '',
    });
    pushToast('success', 'Sample data restored.');
  }, [pushToast, updateState]);

  const clearAll = useCallback(() => {
    const preferences: Preferences = {
      goal: 'general-fitness',
      days: ['Mon', 'Wed', 'Fri'],
      equipment: ['none'],
      minutesPerSession: 30,
    };
    updateState({
      preferences,
      plan: generatePlan(preferences, EXERCISES),
      log: [],
      variant: 0,
      planSummary: '',
    });
    pushToast('info', 'All data cleared. Start fresh!');
  }, [pushToast, updateState]);

  const value = useMemo<AppContextValue>(
    () => ({
      preferences: state.preferences,
      plan: state.plan,
      log: state.log,
      planSummary: state.planSummary,
      toasts,
      loadingFitness,
      generatingPlan,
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
      reloadFitnessData,
      pushToast,
      dismissToast,
      chatbotOpen,
      setChatbotOpen,
    }),
    [
      state,
      toasts,
      loadingFitness,
      generatingPlan,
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
      reloadFitnessData,
      pushToast,
      dismissToast,
      chatbotOpen,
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

/** Optional variant of `useApp` for widgets that may also render standalone in tests. */
export function useOptionalApp(): AppContextValue | null {
  return useContext(AppContext);
}
