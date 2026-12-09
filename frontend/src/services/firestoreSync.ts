// ---------------------------------------------------------------------------
// Cloud Firestore persistence helpers for FitPlanner.
//
// Strictly gated on verified Firebase Auth (`auth.currentUser?.emailVerified`),
// adhering to `firebase-blueprint.json` schemas, `firestore.rules`, and
// structured `handleFirestoreError` diagnostics.
// ---------------------------------------------------------------------------

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuthUser,
  DayOfWeek,
  Equipment,
  FocusArea,
  Goal,
  LogEntry,
  PlanDay,
  Preferences,
  UserRecord,
} from '../types';

const VALID_FOCUS_AREAS = new Set<FocusArea>([
  'abs',
  'arms',
  'back',
  'chest',
  'glutes',
  'legs',
  'shoulder',
  'full_body',
]);

const VALID_GOALS = new Set<Goal>([
  'weight-loss',
  'muscle-building',
  'general-fitness',
  'flexibility',
  'endurance',
]);

const VALID_DAYS = new Set<DayOfWeek>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

const VALID_EQUIPMENT = new Set<Equipment>([
  'none',
  'dumbbells',
  'resistance-bands',
  'full-gym',
]);

// Serialize Firestore sync operations so rapid auth/state updates never race
// `getDoc -> setDoc` (create) against `updateDoc` (update).
let syncQueue: Promise<unknown> = Promise.resolve();

function enqueueSync<T>(task: () => Promise<T>): Promise<T> {
  const run = syncQueue.then(task, task);
  syncQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  return cleaned || fallback;
}

function normalizeFullName(rawName?: string | null): string {
  const trimmed = String(rawName || '').trim();
  if (trimmed.length >= 2) return trimmed.slice(0, 60);
  return 'FitPlanner User';
}

function normalizeFocusAreas(raw: unknown): FocusArea[] | undefined {
  const parts = Array.isArray(raw)
    ? raw.map((item) => String(item || '').trim())
    : typeof raw === 'string'
      ? raw.split(',').map((item) => item.trim())
      : [];

  const unique: FocusArea[] = [];
  for (const part of parts) {
    if (VALID_FOCUS_AREAS.has(part as FocusArea) && !unique.includes(part as FocusArea)) {
      unique.push(part as FocusArea);
    }
    if (unique.length >= 8) break;
  }
  return unique.length > 0 ? unique : undefined;
}

function normalizeLogDate(raw: unknown): string {
  const text = String(raw || '').trim().slice(0, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return new Date().toISOString().slice(0, 10);
}

function sanitizePreferences(prefs: Preferences): Preferences {
  const goal: Goal = VALID_GOALS.has(prefs.goal) ? prefs.goal : 'general-fitness';
  const days = Array.isArray(prefs.days)
    ? prefs.days.filter((d): d is DayOfWeek => VALID_DAYS.has(d)).slice(0, 7)
    : [];
  const equipmentRaw = Array.isArray(prefs.equipment)
    ? prefs.equipment.filter((e): e is Equipment => VALID_EQUIPMENT.has(e)).slice(0, 4)
    : [];
  const equipment: Equipment[] = equipmentRaw.length > 0 ? equipmentRaw : ['none'];
  const minutesPerSession = Math.max(5, Math.min(300, Number(prefs.minutesPerSession) || 40));

  return {
    goal,
    days,
    equipment,
    minutesPerSession,
  };
}

function getVerifiedUid(): string | null {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return null;
  return u.uid;
}

async function syncUserProfileInner(
  appUser: AuthUser,
  onboarding?: UserRecord | null,
): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;

  const email = (auth.currentUser?.email || appUser.email || '').trim().toLowerCase().slice(0, 120);
  if (email.length < 3) return false;

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const fullName = normalizeFullName(onboarding?.fullName || appUser.fullName);
  const onboardingCompleted = Boolean(appUser.onboardingCompleted);

  const onboardingFields: Record<string, unknown> = {};
  if (onboarding) {
    onboardingFields.motivation = String(onboarding.motivation || '').slice(0, 40);
    onboardingFields.experienceLevel = String(onboarding.experienceLevel || '').slice(0, 40);
    onboardingFields.activityLevel = String(onboarding.activityLevel || '').slice(0, 40);
    onboardingFields.daysPerWeek = Math.max(1, Math.min(7, Number(onboarding.daysPerWeek) || 3));
    onboardingFields.sessionDuration = Math.max(
      5,
      Math.min(300, Number(onboarding.sessionDuration) || 40),
    );
    const focusAreas = normalizeFocusAreas(onboarding.focusAreas);
    if (focusAreas) {
      onboardingFields.focusAreas = focusAreas;
    }
  }

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        uid,
        fullName,
        email,
        onboardingCompleted,
        ...onboardingFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return true;
  }

  const existingData = snap.data() || {};
  const changed =
    existingData.fullName !== fullName ||
    Boolean(existingData.onboardingCompleted) !== onboardingCompleted ||
    (onboarding !== undefined &&
      onboarding !== null &&
      (existingData.motivation !== onboardingFields.motivation ||
        existingData.experienceLevel !== onboardingFields.experienceLevel ||
        existingData.activityLevel !== onboardingFields.activityLevel ||
        existingData.daysPerWeek !== onboardingFields.daysPerWeek ||
        existingData.sessionDuration !== onboardingFields.sessionDuration ||
        JSON.stringify(existingData.focusAreas ?? null) !==
          JSON.stringify(onboardingFields.focusAreas ?? null)));

  if (!changed) {
    return true;
  }

  try {
    await updateDoc(userRef, {
      fullName,
      onboardingCompleted,
      ...onboardingFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
  return true;
}

/** Ensure the owner's `/users/{uid}` document exists and stays updated. */
export async function syncUserProfileToFirestore(
  appUser: AuthUser,
  onboarding?: UserRecord | null,
): Promise<boolean> {
  return enqueueSync(() => syncUserProfileInner(appUser, onboarding));
}

/** Sync preferences, 7-day plan, and recent workout logs to Cloud Firestore. */
export async function syncFitnessStateToFirestore(params: {
  appUser: AuthUser;
  onboarding?: UserRecord | null;
  preferences: Preferences;
  plan: PlanDay[];
  log: LogEntry[];
  variant: number;
  planSummary?: string;
}): Promise<void> {
  return enqueueSync(async () => {
    const uid = getVerifiedUid();
    if (!uid) return;

    const profileReady = await syncUserProfileInner(params.appUser, params.onboarding);
    if (!profileReady) return;

    const safePlan = Array.isArray(params.plan) ? params.plan.slice(0, 7) : [];
    if (safePlan.length === 7) {
      const statePath = `users/${uid}/fitness/state`;
      const stateRef = doc(db, 'users', uid, 'fitness', 'state');
      const safePrefs = sanitizePreferences(params.preferences);
      const safeVariant = Math.max(0, Math.min(1000000, Number(params.variant) || 0));
      const safeSummary = String(params.planSummary || '').slice(0, 1000);

      let stateSnap;
      try {
        stateSnap = await getDoc(stateRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, statePath);
      }

      if (!stateSnap.exists()) {
        try {
          await setDoc(stateRef, {
            ownerId: uid,
            preferences: safePrefs,
            plan: safePlan,
            variant: safeVariant,
            planSummary: safeSummary,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, statePath);
        }
      } else {
        try {
          await updateDoc(stateRef, {
            preferences: safePrefs,
            plan: safePlan,
            variant: safeVariant,
            planSummary: safeSummary,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, statePath);
        }
      }
    }

    // Persist up to 50 recent logs as subcollection docs so docs stay well below 1MB.
    const recentLogs = Array.isArray(params.log) ? params.log.slice(0, 50) : [];
    if (recentLogs.length === 0) return;

    const logsPath = `users/${uid}/workoutLogs`;
    let existingLogsSnap;
    try {
      const existingQuery = query(
        collection(db, 'users', uid, 'workoutLogs'),
        where('ownerId', '==', uid),
        limit(50),
      );
      existingLogsSnap = await getDocs(existingQuery);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, logsPath);
    }

    const existingLogs = new Map<string, Record<string, unknown>>();
    for (const d of existingLogsSnap.docs) {
      existingLogs.set(d.id, d.data());
    }

    try {
      const batch = writeBatch(db);
      let pendingWrites = 0;

      for (const entry of recentLogs) {
        const logId = sanitizeId(entry.id, 'log');
        const logRef = doc(db, 'users', uid, 'workoutLogs', logId);
        const mutableFields = {
          date: normalizeLogDate(entry.date),
          exerciseId: String(entry.exerciseId || 'custom').trim().slice(0, 64) || 'custom',
          exerciseName: String(entry.exerciseName || 'Workout').trim().slice(0, 100) || 'Workout',
          reps: Math.max(0, Math.min(1000, Number(entry.reps) || 0)),
          durationSeconds: Math.max(0, Math.min(86400, Number(entry.durationSeconds) || 0)),
          completed: Boolean(entry.completed),
          notes: String(entry.notes || '').slice(0, 500),
        };

        const existingDoc = existingLogs.get(logId);
        if (existingDoc) {
          const isDirty =
            existingDoc.date !== mutableFields.date ||
            existingDoc.exerciseId !== mutableFields.exerciseId ||
            existingDoc.exerciseName !== mutableFields.exerciseName ||
            existingDoc.reps !== mutableFields.reps ||
            existingDoc.durationSeconds !== mutableFields.durationSeconds ||
            Boolean(existingDoc.completed) !== mutableFields.completed ||
            (existingDoc.notes ?? '') !== mutableFields.notes;

          if (isDirty) {
            batch.update(logRef, mutableFields);
            pendingWrites += 1;
          }
        } else {
          batch.set(logRef, {
            ownerId: uid,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
          pendingWrites += 1;
        }
      }

      if (pendingWrites > 0) {
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, logsPath);
    }
  });
}

/** Optional read of Firestore workout logs & fitness state for verification. */
export async function loadFitnessStateFromFirestore(): Promise<{
  preferences?: Preferences;
  plan?: PlanDay[];
  logCount: number;
} | null> {
  const uid = getVerifiedUid();
  if (!uid) return null;

  const statePath = `users/${uid}/fitness/state`;
  const logsPath = `users/${uid}/workoutLogs`;

  let stateSnap;
  try {
    stateSnap = await getDoc(doc(db, 'users', uid, 'fitness', 'state'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, statePath);
  }

  let logsSnap;
  try {
    const q = query(
      collection(db, 'users', uid, 'workoutLogs'),
      where('ownerId', '==', uid),
      limit(50),
    );
    logsSnap = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, logsPath);
  }

  if (!stateSnap.exists()) {
    return { logCount: logsSnap.size };
  }

  const data = stateSnap.data();
  return {
    preferences: data.preferences as Preferences | undefined,
    plan: data.plan as PlanDay[] | undefined,
    logCount: logsSnap.size,
  };
}
