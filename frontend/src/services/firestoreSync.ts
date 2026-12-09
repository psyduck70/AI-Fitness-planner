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
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { AuthUser, LogEntry, PlanDay, Preferences, UserRecord } from '../types';

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  return cleaned || fallback;
}

function getVerifiedUid(): string | null {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return null;
  return u.uid;
}

/** Ensure the owner's `/users/{uid}` document exists and stays updated. */
export async function syncUserProfileToFirestore(
  appUser: AuthUser,
  onboarding?: UserRecord | null,
): Promise<boolean> {
  const uid = getVerifiedUid();
  if (!uid) return false;

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    const fullName = (onboarding?.fullName || appUser.fullName || 'FitPlanner User').slice(0, 60);
    const email = (auth.currentUser?.email || appUser.email || '').slice(0, 120);

    const payload: Record<string, unknown> = {
      uid,
      fullName,
      email,
      onboardingCompleted: Boolean(appUser.onboardingCompleted),
      updatedAt: serverTimestamp(),
    };

    if (onboarding) {
      payload.motivation = String(onboarding.motivation || '').slice(0, 40);
      payload.experienceLevel = String(onboarding.experienceLevel || '').slice(0, 40);
      payload.activityLevel = String(onboarding.activityLevel || '').slice(0, 40);
      payload.daysPerWeek = Math.max(1, Math.min(7, Number(onboarding.daysPerWeek) || 3));
      payload.sessionDuration = Math.max(5, Math.min(300, Number(onboarding.sessionDuration) || 40));
      if (Array.isArray(onboarding.focusAreas) && onboarding.focusAreas.length > 0) {
        payload.focusAreas = onboarding.focusAreas.slice(0, 8);
      }
    }

    if (!snap.exists()) {
      await setDoc(userRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        userRef,
        {
          ...payload,
          createdAt: snap.data().createdAt ?? serverTimestamp(),
        },
        { merge: true },
      );
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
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
  const uid = getVerifiedUid();
  if (!uid) return;

  await syncUserProfileToFirestore(params.appUser, params.onboarding);

  const statePath = `users/${uid}/fitness/state`;
  const stateRef = doc(db, 'users', uid, 'fitness', 'state');

  const safePrefs: Preferences = {
    goal: params.preferences.goal,
    days: Array.isArray(params.preferences.days) ? params.preferences.days.slice(0, 7) : [],
    equipment:
      Array.isArray(params.preferences.equipment) && params.preferences.equipment.length > 0
        ? params.preferences.equipment.slice(0, 4)
        : ['none'],
    minutesPerSession: Math.max(5, Math.min(300, Number(params.preferences.minutesPerSession) || 40)),
  };

  try {
    await setDoc(stateRef, {
      ownerId: uid,
      preferences: safePrefs,
      plan: params.plan.slice(0, 7),
      variant: Math.max(0, Math.min(1000000, Number(params.variant) || 0)),
      planSummary: String(params.planSummary || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, statePath);
  }

  // Persist up to 50 recent logs as subcollection docs so docs stay well below 1MB.
  const recentLogs = params.log.slice(0, 50);
  if (recentLogs.length === 0) return;

  const logsPath = `users/${uid}/workoutLogs`;
  try {
    const batch = writeBatch(db);
    for (const entry of recentLogs) {
      const logId = sanitizeId(entry.id, 'log');
      const logRef = doc(db, 'users', uid, 'workoutLogs', logId);
      batch.set(
        logRef,
        {
          ownerId: uid,
          date: String(entry.date || '').slice(0, 20),
          exerciseId: String(entry.exerciseId || 'custom').slice(0, 64),
          exerciseName: String(entry.exerciseName || 'Workout').slice(0, 100),
          reps: Math.max(0, Math.min(1000, Number(entry.reps) || 0)),
          durationSeconds: Math.max(0, Math.min(86400, Number(entry.durationSeconds) || 0)),
          completed: Boolean(entry.completed),
          notes: String(entry.notes || '').slice(0, 500),
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, logsPath);
  }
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
