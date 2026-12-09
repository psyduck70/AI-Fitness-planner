import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const batchSet = vi.fn();
  const batchUpdate = vi.fn();
  const batchCommit = vi.fn().mockResolvedValue(undefined);
  const getDoc = vi.fn();
  const getDocs = vi.fn();
  const setDoc = vi.fn().mockResolvedValue(undefined);
  const updateDoc = vi.fn().mockResolvedValue(undefined);
  const doc = vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }));
  const collection = vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }));
  const query = vi.fn((...args: unknown[]) => ({ args }));
  const where = vi.fn((...args: unknown[]) => ({ args }));
  const limit = vi.fn((n: number) => ({ n }));
  const serverTimestamp = vi.fn(() => '__SERVER_TIMESTAMP__');
  const writeBatch = vi.fn(() => ({
    set: batchSet,
    update: batchUpdate,
    commit: batchCommit,
  }));
  const handleFirestoreError = vi.fn((error: unknown, operationType: string, path: string | null) => {
    throw new Error(JSON.stringify({ error: String(error), operationType, path }));
  });

  const auth = {
    currentUser: {
      uid: 'uid_test_123',
      email: 'athlete@example.com',
      emailVerified: true,
    } as { uid: string; email: string; emailVerified: boolean } | null,
  };

  return {
    auth,
    batchSet,
    batchUpdate,
    batchCommit,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    doc,
    collection,
    query,
    where,
    limit,
    serverTimestamp,
    writeBatch,
    handleFirestoreError,
  };
});

vi.mock('firebase/firestore', () => ({
  collection: mocks.collection,
  doc: mocks.doc,
  getDoc: mocks.getDoc,
  getDocs: mocks.getDocs,
  limit: mocks.limit,
  query: mocks.query,
  serverTimestamp: mocks.serverTimestamp,
  setDoc: mocks.setDoc,
  updateDoc: mocks.updateDoc,
  where: mocks.where,
  writeBatch: mocks.writeBatch,
}));

vi.mock('../firebase', () => ({
  auth: mocks.auth,
  db: {},
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: mocks.handleFirestoreError,
}));

import { syncFitnessStateToFirestore, syncUserProfileToFirestore } from './firestoreSync';
import type { AuthUser, PlanDay, Preferences } from '../types';

const BASE_USER: AuthUser = {
  id: 'FP-000001',
  fullName: 'A',
  email: 'athlete@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  onboardingCompleted: false,
};

const BASE_PREFS: Preferences = {
  goal: 'general-fitness',
  days: ['Mon', 'Wed', 'Fri'],
  equipment: ['none'],
  minutesPerSession: 40,
};

const BASE_PLAN: PlanDay[] = (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).map((day) => ({
  day,
  isRest: day === 'Tue' || day === 'Thu' || day === 'Sat' || day === 'Sun',
  label: 'Training',
  activities: [],
}));

describe('firestoreSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.currentUser = {
      uid: 'uid_test_123',
      email: 'athlete@example.com',
      emailVerified: true,
    };
  });

  it('creates /users/{uid} with valid minimum fullName and server timestamps', async () => {
    mocks.getDoc.mockResolvedValueOnce({ exists: () => false });

    const result = await syncUserProfileToFirestore(BASE_USER, null);
    expect(result).toBe(true);
    expect(mocks.setDoc).toHaveBeenCalledTimes(1);
    const [, payload] = mocks.setDoc.mock.calls[0];
    expect(payload).toMatchObject({
      uid: 'uid_test_123',
      fullName: 'FitPlanner User',
      email: 'athlete@example.com',
      onboardingCompleted: false,
      createdAt: '__SERVER_TIMESTAMP__',
      updatedAt: '__SERVER_TIMESTAMP__',
    });
  });

  it('updates existing /users/{uid} via updateDoc without immutable fields (uid, email, createdAt)', async () => {
    mocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        uid: 'uid_test_123',
        fullName: 'Old Name',
        email: 'athlete@example.com',
        onboardingCompleted: false,
      }),
    });

    await syncUserProfileToFirestore(
      { ...BASE_USER, fullName: 'Alex Carter', onboardingCompleted: true },
      {
        userId: 'FP-000001',
        fullName: 'Alex Carter',
        motivation: 'Build Muscle',
        experienceLevel: 'Intermediate',
        activityLevel: 'Moderate Active',
        daysPerWeek: 4,
        sessionDuration: 45,
        createdAt: '2026-01-01T00:00:00.000Z',
        focusAreas: 'chest, back, invalid_group' as unknown as [],
      },
    );

    expect(mocks.updateDoc).toHaveBeenCalledTimes(1);
    const [, updatePayload] = mocks.updateDoc.mock.calls[0];
    expect(updatePayload).not.toHaveProperty('uid');
    expect(updatePayload).not.toHaveProperty('email');
    expect(updatePayload).not.toHaveProperty('createdAt');
    expect(updatePayload.focusAreas).toEqual(['chest', 'back']);
    expect(updatePayload.updatedAt).toBe('__SERVER_TIMESTAMP__');
  });

  it('reports OperationType.GET if reading /users/{uid} fails permissions', async () => {
    mocks.getDoc.mockRejectedValueOnce(new Error('Missing or insufficient permissions.'));

    await expect(syncUserProfileToFirestore(BASE_USER, null)).rejects.toThrow('"operationType":"get"');
    expect(mocks.handleFirestoreError).toHaveBeenCalledWith(
      expect.any(Error),
      'get',
      'users/uid_test_123',
    );
  });

  it('updates existing workoutLogs without overwriting createdAt and creates only new logs', async () => {
    // 1. users/{uid} exists and unchanged -> skipped
    mocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        uid: 'uid_test_123',
        fullName: 'Alex Carter',
        email: 'athlete@example.com',
        onboardingCompleted: true,
      }),
    });
    // 2. fitness/state exists -> updateDoc without ownerId
    mocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ ownerId: 'uid_test_123' }),
    });
    // 3. existing workoutLogs query returns log_1
    mocks.getDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'log_1',
          data: () => ({
            ownerId: 'uid_test_123',
            date: '2026-05-01',
            exerciseId: 'pushup',
            exerciseName: 'Push-Up',
            reps: 10,
            durationSeconds: 120,
            completed: true,
            notes: 'Old note',
          }),
        },
      ],
    });

    await syncFitnessStateToFirestore({
      appUser: { ...BASE_USER, fullName: 'Alex Carter', onboardingCompleted: true },
      preferences: BASE_PREFS,
      plan: BASE_PLAN,
      variant: 1,
      planSummary: 'Balanced plan',
      log: [
        {
          id: 'log_1',
          date: '2026-05-01',
          exerciseId: 'pushup',
          exerciseName: 'Push-Up',
          reps: 15,
          durationSeconds: 120,
          completed: true,
          notes: 'Old note',
          createdAt: '2026-05-01T10:00:00.000Z',
        },
        {
          id: 'log_2',
          date: '2026-05-02',
          exerciseId: 'plank',
          exerciseName: 'Plank',
          reps: 1,
          durationSeconds: 60,
          completed: true,
          notes: '',
          createdAt: '2026-05-02T10:00:00.000Z',
        },
      ],
    });

    expect(mocks.updateDoc).toHaveBeenCalledTimes(1);
    expect(mocks.updateDoc.mock.calls[0][1]).not.toHaveProperty('ownerId');

    expect(mocks.batchUpdate).toHaveBeenCalledTimes(1);
    const [, updatedLogFields] = mocks.batchUpdate.mock.calls[0];
    expect(updatedLogFields).not.toHaveProperty('createdAt');
    expect(updatedLogFields).not.toHaveProperty('ownerId');
    expect(updatedLogFields.reps).toBe(15);

    expect(mocks.batchSet).toHaveBeenCalledTimes(1);
    const [, createdLogFields] = mocks.batchSet.mock.calls[0];
    expect(createdLogFields.ownerId).toBe('uid_test_123');
    expect(createdLogFields.createdAt).toBe('__SERVER_TIMESTAMP__');
    expect(mocks.batchCommit).toHaveBeenCalledTimes(1);
  });
});
