// ---------------------------------------------------------------------------
// Excel-backed database store (reusing backend/data/users.xlsx via ExcelJS).
//
// Worksheets stored in `backend/data/users.xlsx`:
// - `users`: authenticated accounts (id, full_name, email, password_hash, ...)
// - `sessions`: active HTTP-only session tokens (hashed)
// - `password_resets`: time-limited password reset tokens (hashed)
// - `Users`: onboarding questionnaire profiles linked by userId
// - `fitness_data`: per-user preferences, weekly plan, and workout logs
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import {
  DEFAULT_PREFERENCES,
  buildDefaultPlan,
  createInitialFitnessState,
  daysForFrequency,
  mapMotivationToGoal,
} from './planDefaults.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path of the shared workbook database. */
export const USERS_FILE = path.resolve(__dirname, '../../data/users.xlsx');

const DATA_DIR = path.dirname(USERS_FILE);

const AUTH_USERS_SHEET = 'users';
const SESSIONS_SHEET = 'sessions';
const RESETS_SHEET = 'password_resets';
const ONBOARDING_SHEET = 'onboarding_profiles';
const FITNESS_SHEET = 'fitness_data';

const ID_PREFIX = 'FP-';
const ID_PAD = 6;

const AUTH_USER_HEADERS = [
  { key: 'id', header: 'id', width: 16 },
  { key: 'full_name', header: 'full_name', width: 26 },
  { key: 'email', header: 'email', width: 32 },
  { key: 'password_hash', header: 'password_hash', width: 66 },
  { key: 'created_at', header: 'created_at', width: 28 },
  { key: 'updated_at', header: 'updated_at', width: 28 },
  { key: 'onboarding_completed', header: 'onboarding_completed', width: 22 },
  { key: 'firebase_uid', header: 'firebase_uid', width: 32 },
];

const SESSION_HEADERS = [
  { key: 'token_hash', header: 'token_hash', width: 68 },
  { key: 'user_id', header: 'user_id', width: 16 },
  { key: 'remember_me', header: 'remember_me', width: 14 },
  { key: 'expires_at', header: 'expires_at', width: 28 },
  { key: 'created_at', header: 'created_at', width: 28 },
];

const RESET_HEADERS = [
  { key: 'token_hash', header: 'token_hash', width: 68 },
  { key: 'user_id', header: 'user_id', width: 16 },
  { key: 'expires_at', header: 'expires_at', width: 28 },
  { key: 'used_at', header: 'used_at', width: 28 },
  { key: 'created_at', header: 'created_at', width: 28 },
];

const ONBOARDING_HEADERS = [
  { key: 'userId', header: 'User ID', width: 16 },
  { key: 'fullName', header: 'Full Name', width: 26 },
  { key: 'motivation', header: 'Motivation', width: 20 },
  { key: 'experienceLevel', header: 'Experience Level', width: 20 },
  { key: 'activityLevel', header: 'Activity Level', width: 22 },
  { key: 'daysPerWeek', header: 'Days Per Week', width: 16, numeric: true },
  { key: 'sessionDuration', header: 'Session Duration (min)', width: 24, numeric: true },
  { key: 'createdAt', header: 'Created At', width: 28 },
  { key: 'focusAreas', header: 'Focus Areas', width: 34 },
];

const FITNESS_HEADERS = [
  { key: 'user_id', header: 'user_id', width: 16 },
  { key: 'preferences_json', header: 'preferences_json', width: 50 },
  { key: 'plan_json', header: 'plan_json', width: 80 },
  { key: 'log_json', header: 'log_json', width: 80 },
  { key: 'variant', header: 'variant', width: 12, numeric: true },
  { key: 'updated_at', header: 'updated_at', width: 28 },
  { key: 'plan_summary', header: 'plan_summary', width: 64 },
];

// Serialise all workbook reads + writes so concurrent requests never clobber users.xlsx.
let workbookQueue = Promise.resolve();

function withWorkbookLock(task) {
  const result = workbookQueue.then(task);
  workbookQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function cellToString(raw) {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === 'object') {
    if ('text' in raw && raw.text !== undefined) return String(raw.text);
    if ('result' in raw && raw.result !== undefined) return String(raw.result);
    if ('richText' in raw && Array.isArray(raw.richText)) {
      return raw.richText.map((part) => part.text || '').join('');
    }
  }
  return String(raw);
}

function formatUserId(sequence) {
  return `${ID_PREFIX}${String(sequence).padStart(ID_PAD, '0')}`;
}

function nextSequence(ids) {
  let max = 0;
  for (const id of ids) {
    const match = /^FP-(\d+)$/.exec(String(id || ''));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + 1;
}

async function loadWorkbook() {
  const workbook = new ExcelJS.Workbook();
  if (fs.existsSync(USERS_FILE)) {
    await workbook.xlsx.readFile(USERS_FILE);
  }
  return workbook;
}

async function saveWorkbook(workbook) {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  await workbook.xlsx.writeFile(USERS_FILE);
}

function ensureSheet(workbook, name, headers) {
  let sheet = workbook.getWorksheet(name);
  if (!sheet) {
    sheet = workbook.addWorksheet(name);
  }
  headers.forEach((col, index) => {
    sheet.getColumn(index + 1).width = col.width;
    sheet.getRow(1).getCell(index + 1).value = col.header;
  });
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).alignment = { vertical: 'middle' };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  return sheet;
}

function readRows(sheet, headers) {
  if (!sheet) return [];
  const rows = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record = {};
    headers.forEach((col, index) => {
      const text = cellToString(row.getCell(index + 1).value);
      record[col.key] = col.numeric ? Number(text) || 0 : text;
    });
    const firstKey = headers[0].key;
    if (record[firstKey]) {
      rows.push({ rowNumber, record });
    }
  });
  return rows;
}

function rewriteSheetRows(workbook, name, headers, records) {
  const existing = workbook.getWorksheet(name);
  if (existing) {
    workbook.removeWorksheet(existing.id);
  }
  const sheet = ensureSheet(workbook, name, headers);
  for (const record of records) {
    sheet.addRow(headers.map((col) => record[col.key]));
  }
  return sheet;
}

/** Never expose password_hash or internal DB fields to frontend responses. */
export function sanitizeUser(userRow) {
  if (!userRow) return null;
  return {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    createdAt: userRow.created_at,
    updatedAt: userRow.updated_at,
    onboardingCompleted: userRow.onboarding_completed === 'true' || userRow.onboarding_completed === true,
  };
}

// ---------------------------------------------------------------------------
// Auth accounts (`users` sheet)
// ---------------------------------------------------------------------------

export function createAccount({ fullName, email, passwordHash }) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const usersSheet = ensureSheet(workbook, AUTH_USERS_SHEET, AUTH_USER_HEADERS);
    const onboardingSheet = ensureSheet(workbook, ONBOARDING_SHEET, ONBOARDING_HEADERS);
    const fitnessSheet = ensureSheet(workbook, FITNESS_SHEET, FITNESS_HEADERS);

    const existingUsers = readRows(usersSheet, AUTH_USER_HEADERS).map((r) => r.record);
    if (existingUsers.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      const err = new Error('An account with this email address already exists.');
      err.code = 'DUPLICATE_EMAIL';
      throw err;
    }

    const existingOnboarding = readRows(onboardingSheet, ONBOARDING_HEADERS).map((r) => r.record);
    const allIds = [
      ...existingUsers.map((u) => u.id),
      ...existingOnboarding.map((u) => u.userId),
    ];
    const id = formatUserId(nextSequence(allIds));
    const now = new Date().toISOString();

    const userRecord = {
      id,
      full_name: fullName,
      email: email.toLowerCase(),
      password_hash: passwordHash,
      created_at: now,
      updated_at: now,
      onboarding_completed: 'false',
      firebase_uid: '',
    };
    usersSheet.addRow(AUTH_USER_HEADERS.map((col) => userRecord[col.key]));

    const initialFitness = createInitialFitnessState(DEFAULT_PREFERENCES);
    const fitnessRecord = {
      user_id: id,
      preferences_json: JSON.stringify(initialFitness.preferences),
      plan_json: JSON.stringify(initialFitness.plan),
      log_json: JSON.stringify(initialFitness.log),
      variant: initialFitness.variant,
      updated_at: now,
      plan_summary: '',
    };
    fitnessSheet.addRow(FITNESS_HEADERS.map((col) => fitnessRecord[col.key]));

    await saveWorkbook(workbook);
    return sanitizeUser(userRecord);
  });
}

export function findOrCreateFirebaseAccount({ firebaseUid, email, fullName }) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const usersSheet = ensureSheet(workbook, AUTH_USERS_SHEET, AUTH_USER_HEADERS);
    const onboardingSheet = ensureSheet(workbook, ONBOARDING_SHEET, ONBOARDING_HEADERS);
    const fitnessSheet = ensureSheet(workbook, FITNESS_SHEET, FITNESS_HEADERS);

    const existingUsers = readRows(usersSheet, AUTH_USER_HEADERS).map((r) => r.record);
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const now = new Date().toISOString();

    const matched = existingUsers.find(
      (u) =>
        (firebaseUid && u.firebase_uid === firebaseUid) ||
        (normalizedEmail && u.email.toLowerCase() === normalizedEmail),
    );

    if (matched) {
      if (firebaseUid && matched.firebase_uid !== firebaseUid) {
        const updatedRows = existingUsers.map((u) =>
          u.id === matched.id
            ? { ...u, firebase_uid: firebaseUid, updated_at: now }
            : u,
        );
        rewriteSheetRows(workbook, AUTH_USERS_SHEET, AUTH_USER_HEADERS, updatedRows);
        await saveWorkbook(workbook);
        return sanitizeUser({ ...matched, firebase_uid: firebaseUid, updated_at: now });
      }
      return sanitizeUser(matched);
    }

    const existingOnboarding = readRows(onboardingSheet, ONBOARDING_HEADERS).map((r) => r.record);
    const allIds = [
      ...existingUsers.map((u) => u.id),
      ...existingOnboarding.map((u) => u.userId),
    ];
    const id = formatUserId(nextSequence(allIds));

    const userRecord = {
      id,
      full_name: fullName || 'FitPlanner User',
      email: normalizedEmail,
      password_hash: 'FIREBASE_AUTH',
      created_at: now,
      updated_at: now,
      onboarding_completed: 'false',
      firebase_uid: firebaseUid || '',
    };
    usersSheet.addRow(AUTH_USER_HEADERS.map((col) => userRecord[col.key]));

    const initialFitness = createInitialFitnessState(DEFAULT_PREFERENCES);
    const fitnessRecord = {
      user_id: id,
      preferences_json: JSON.stringify(initialFitness.preferences),
      plan_json: JSON.stringify(initialFitness.plan),
      log_json: JSON.stringify(initialFitness.log),
      variant: initialFitness.variant,
      updated_at: now,
      plan_summary: '',
    };
    fitnessSheet.addRow(FITNESS_HEADERS.map((col) => fitnessRecord[col.key]));

    await saveWorkbook(workbook);
    return sanitizeUser(userRecord);
  });
}

export function findUserByEmail(email) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const sheet = workbook.getWorksheet(AUTH_USERS_SHEET);
    const rows = readRows(sheet, AUTH_USER_HEADERS);
    const target = String(email || '').toLowerCase();
    const found = rows.find(({ record }) => record.email.toLowerCase() === target);
    return found ? found.record : null;
  });
}

export function findUserById(userId) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const sheet = workbook.getWorksheet(AUTH_USERS_SHEET);
    const rows = readRows(sheet, AUTH_USER_HEADERS);
    const found = rows.find(({ record }) => record.id === userId);
    return found ? sanitizeUser(found.record) : null;
  });
}

// ---------------------------------------------------------------------------
// Sessions (`sessions` sheet)
// ---------------------------------------------------------------------------

export function createSession({ tokenHash, userId, rememberMe, expiresAt }) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const sheet = ensureSheet(workbook, SESSIONS_SHEET, SESSION_HEADERS);
    const now = Date.now();
    const existing = readRows(sheet, SESSION_HEADERS)
      .map((r) => r.record)
      .filter((s) => new Date(s.expires_at).getTime() > now);

    const record = {
      token_hash: tokenHash,
      user_id: userId,
      remember_me: rememberMe ? 'true' : 'false',
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };
    rewriteSheetRows(workbook, SESSIONS_SHEET, SESSION_HEADERS, [...existing, record]);
    await saveWorkbook(workbook);
    return record;
  });
}

export function findValidSession(tokenHash) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const sessionSheet = workbook.getWorksheet(SESSIONS_SHEET);
    const usersSheet = workbook.getWorksheet(AUTH_USERS_SHEET);
    if (!sessionSheet || !usersSheet) return null;

    const now = Date.now();
    const sessions = readRows(sessionSheet, SESSION_HEADERS).map((r) => r.record);
    const match = sessions.find(
      (s) => s.token_hash === tokenHash && new Date(s.expires_at).getTime() > now,
    );
    if (!match) return null;

    const users = readRows(usersSheet, AUTH_USER_HEADERS).map((r) => r.record);
    const userRow = users.find((u) => u.id === match.user_id);
    if (!userRow) return null;

    return {
      session: match,
      user: sanitizeUser(userRow),
    };
  });
}

export function deleteSession(tokenHash) {
  return withWorkbookLock(async () => {
    if (!tokenHash) return;
    const workbook = await loadWorkbook();
    const sheet = workbook.getWorksheet(SESSIONS_SHEET);
    if (!sheet) return;

    const remaining = readRows(sheet, SESSION_HEADERS)
      .map((r) => r.record)
      .filter((s) => s.token_hash !== tokenHash);
    rewriteSheetRows(workbook, SESSIONS_SHEET, SESSION_HEADERS, remaining);
    await saveWorkbook(workbook);
  });
}

// ---------------------------------------------------------------------------
// Password resets (`password_resets` sheet)
// ---------------------------------------------------------------------------

export function createPasswordReset({ tokenHash, userId, expiresAt }) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const sheet = ensureSheet(workbook, RESETS_SHEET, RESET_HEADERS);
    const now = Date.now();

    // Prune expired tokens and keep active ones.
    const existing = readRows(sheet, RESET_HEADERS)
      .map((r) => r.record)
      .filter((r) => !r.used_at && new Date(r.expires_at).getTime() > now && r.user_id !== userId);

    const record = {
      token_hash: tokenHash,
      user_id: userId,
      expires_at: expiresAt,
      used_at: '',
      created_at: new Date().toISOString(),
    };

    rewriteSheetRows(workbook, RESETS_SHEET, RESET_HEADERS, [...existing, record]);
    await saveWorkbook(workbook);
    return record;
  });
}

export function consumePasswordReset(tokenHash, newPasswordHash) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const resetsSheet = workbook.getWorksheet(RESETS_SHEET);
    const usersSheet = workbook.getWorksheet(AUTH_USERS_SHEET);
    if (!resetsSheet || !usersSheet) return null;

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const resets = readRows(resetsSheet, RESET_HEADERS).map((r) => r.record);
    const targetReset = resets.find(
      (r) => r.token_hash === tokenHash && !r.used_at && new Date(r.expires_at).getTime() > nowMs,
    );
    if (!targetReset) return null;

    const users = readRows(usersSheet, AUTH_USER_HEADERS).map((r) => r.record);
    let updatedUser = null;
    const nextUsers = users.map((u) => {
      if (u.id === targetReset.user_id) {
        updatedUser = {
          ...u,
          password_hash: newPasswordHash,
          updated_at: nowIso,
        };
        return updatedUser;
      }
      return u;
    });
    if (!updatedUser) return null;

    const nextResets = resets.map((r) =>
      r.token_hash === tokenHash ? { ...r, used_at: nowIso } : r,
    );

    // Revoke all active sessions for the user whose password was just reset.
    const sessionsSheet = workbook.getWorksheet(SESSIONS_SHEET);
    if (sessionsSheet) {
      const remainingSessions = readRows(sessionsSheet, SESSION_HEADERS)
        .map((r) => r.record)
        .filter((s) => s.user_id !== targetReset.user_id);
      rewriteSheetRows(workbook, SESSIONS_SHEET, SESSION_HEADERS, remainingSessions);
    }

    rewriteSheetRows(workbook, AUTH_USERS_SHEET, AUTH_USER_HEADERS, nextUsers);
    rewriteSheetRows(workbook, RESETS_SHEET, RESET_HEADERS, nextResets);
    await saveWorkbook(workbook);
    return sanitizeUser(updatedUser);
  });
}

// ---------------------------------------------------------------------------
// Onboarding profiles (`Users` sheet) — scoped strictly by authenticated userId
// ---------------------------------------------------------------------------

export function listUsersForAccount(userId) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const sheet = workbook.getWorksheet(ONBOARDING_SHEET);
    if (!sheet) return [];
    return readRows(sheet, ONBOARDING_HEADERS)
      .map((r) => r.record)
      .filter((r) => r.userId === userId);
  });
}

export function saveOnboardingForUser(userId, input, aiPlanResult = null) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const onboardingSheet = ensureSheet(workbook, ONBOARDING_SHEET, ONBOARDING_HEADERS);
    const usersSheet = ensureSheet(workbook, AUTH_USERS_SHEET, AUTH_USER_HEADERS);
    const fitnessSheet = ensureSheet(workbook, FITNESS_SHEET, FITNESS_HEADERS);

    const now = new Date().toISOString();
    const existingProfiles = readRows(onboardingSheet, ONBOARDING_HEADERS)
      .map((r) => r.record)
      .filter((r) => r.userId !== userId);

    const record = {
      userId,
      fullName: input.fullName,
      motivation: input.motivation,
      experienceLevel: input.experienceLevel,
      activityLevel: input.activityLevel,
      daysPerWeek: input.daysPerWeek,
      sessionDuration: input.sessionDuration,
      createdAt: now,
      focusAreas: Array.isArray(input.focusAreas) ? input.focusAreas.join(', ') : '',
    };
    rewriteSheetRows(workbook, ONBOARDING_SHEET, ONBOARDING_HEADERS, [
      ...existingProfiles,
      record,
    ]);

    // Mark user onboarding complete & sync display name if updated.
    const authUsers = readRows(usersSheet, AUTH_USER_HEADERS).map((r) => r.record);
    const updatedUsers = authUsers.map((u) =>
      u.id === userId
        ? {
            ...u,
            full_name: input.fullName || u.full_name,
            onboarding_completed: 'true',
            updated_at: now,
          }
        : u,
    );
    rewriteSheetRows(workbook, AUTH_USERS_SHEET, AUTH_USER_HEADERS, updatedUsers);

    // Derive personalized preferences & initial plan from AI (or defaults),
    // preserving any existing workout log entries for this user.
    const existingFitnessRows = readRows(fitnessSheet, FITNESS_HEADERS).map((r) => r.record);
    const prevFitness = existingFitnessRows.find((f) => f.user_id === userId);
    let existingLog = [];
    let existingEquipment = DEFAULT_PREFERENCES.equipment;
    if (prevFitness) {
      try {
        existingLog = JSON.parse(prevFitness.log_json || '[]');
      } catch {
        existingLog = [];
      }
      try {
        const parsedPrefs = JSON.parse(prevFitness.preferences_json || '{}');
        if (Array.isArray(parsedPrefs.equipment) && parsedPrefs.equipment.length > 0) {
          existingEquipment = parsedPrefs.equipment;
        }
      } catch {
        // Use defaults
      }
    }

    const nextPreferences = aiPlanResult?.preferences || {
      goal: mapMotivationToGoal(input.motivation),
      days: daysForFrequency(input.daysPerWeek),
      equipment: existingEquipment,
      minutesPerSession: Math.max(20, Math.min(90, Number(input.sessionDuration) || 40)),
    };
    const nextPlan = aiPlanResult?.plan || buildDefaultPlan(nextPreferences);
    const nextSummary = aiPlanResult?.planSummary || '';
    const nextFitnessRow = {
      user_id: userId,
      preferences_json: JSON.stringify(nextPreferences),
      plan_json: JSON.stringify(nextPlan),
      log_json: JSON.stringify(existingLog),
      variant: 0,
      updated_at: now,
      plan_summary: nextSummary,
    };

    const otherFitnessRows = existingFitnessRows.filter((f) => f.user_id !== userId);
    rewriteSheetRows(workbook, FITNESS_SHEET, FITNESS_HEADERS, [
      ...otherFitnessRows,
      nextFitnessRow,
    ]);

    await saveWorkbook(workbook);
    return {
      onboarding: record,
      fitness: {
        preferences: nextPreferences,
        plan: nextPlan,
        log: existingLog,
        variant: 0,
        planSummary: nextSummary,
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Per-user fitness data (`fitness_data` sheet)
// ---------------------------------------------------------------------------

export function getFitnessData(userId) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const fitnessSheet = ensureSheet(workbook, FITNESS_SHEET, FITNESS_HEADERS);
    const onboardingSheet = workbook.getWorksheet(ONBOARDING_SHEET);

    const fitnessRows = readRows(fitnessSheet, FITNESS_HEADERS).map((r) => r.record);
    const found = fitnessRows.find((r) => r.user_id === userId);

    const onboardingRows = onboardingSheet
      ? readRows(onboardingSheet, ONBOARDING_HEADERS).map((r) => r.record)
      : [];
    const onboardingProfile = onboardingRows.find((r) => r.userId === userId) || null;

    if (!found) {
      const initial = createInitialFitnessState(DEFAULT_PREFERENCES);
      const now = new Date().toISOString();
      fitnessSheet.addRow(
        FITNESS_HEADERS.map((col) => {
          if (col.key === 'user_id') return userId;
          if (col.key === 'preferences_json') return JSON.stringify(initial.preferences);
          if (col.key === 'plan_json') return JSON.stringify(initial.plan);
          if (col.key === 'log_json') return JSON.stringify(initial.log);
          if (col.key === 'variant') return initial.variant;
          if (col.key === 'plan_summary') return '';
          return now;
        }),
      );
      await saveWorkbook(workbook);
      return { ...initial, planSummary: '', onboardingProfile };
    }

    try {
      return {
        preferences: JSON.parse(found.preferences_json),
        plan: JSON.parse(found.plan_json),
        log: JSON.parse(found.log_json),
        variant: Number(found.variant) || 0,
        planSummary: found.plan_summary || '',
        onboardingProfile,
      };
    } catch {
      const fallback = createInitialFitnessState(DEFAULT_PREFERENCES);
      return { ...fallback, planSummary: '', onboardingProfile };
    }
  });
}

export function saveFitnessData(userId, payload) {
  return withWorkbookLock(async () => {
    const workbook = await loadWorkbook();
    const fitnessSheet = ensureSheet(workbook, FITNESS_SHEET, FITNESS_HEADERS);
    const allRows = readRows(fitnessSheet, FITNESS_HEADERS).map((r) => r.record);
    const existingSelf = allRows.find((r) => r.user_id === userId);
    const existingRows = allRows.filter((r) => r.user_id !== userId);

    const now = new Date().toISOString();
    const planSummary =
      typeof payload.planSummary === 'string'
        ? payload.planSummary
        : existingSelf?.plan_summary || '';
    const record = {
      user_id: userId,
      preferences_json: JSON.stringify(payload.preferences),
      plan_json: JSON.stringify(payload.plan),
      log_json: JSON.stringify(payload.log),
      variant: Number(payload.variant) || 0,
      updated_at: now,
      plan_summary: planSummary,
    };

    rewriteSheetRows(workbook, FITNESS_SHEET, FITNESS_HEADERS, [...existingRows, record]);
    await saveWorkbook(workbook);
    return {
      preferences: payload.preferences,
      plan: payload.plan,
      log: payload.log,
      variant: record.variant,
      planSummary,
      updatedAt: now,
    };
  });
}
