// ---------------------------------------------------------------------------
// Excel-backed user store.
//
// Every new user who completes the onboarding questionnaire is appended as a
// row in `backend/data/users.xlsx`. The workbook itself acts as the database:
// the column headers mirror the fields we collect, and the first column holds
// the unique user ID we generate for each record.
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path of the generated workbook. */
export const USERS_FILE = path.resolve(__dirname, '../../data/users.xlsx');

const DATA_DIR = path.dirname(USERS_FILE);
const SHEET_NAME = 'Users';
const ID_PREFIX = 'FP-';
const ID_PAD = 6;

/** Column definition for the spreadsheet (order is significant when reading). */
const HEADERS = [
  { key: 'userId', header: 'User ID', width: 16 },
  { key: 'fullName', header: 'Full Name', width: 26 },
  { key: 'motivation', header: 'Motivation', width: 20 },
  { key: 'experienceLevel', header: 'Experience Level', width: 20 },
  { key: 'activityLevel', header: 'Activity Level', width: 22 },
  { key: 'daysPerWeek', header: 'Days Per Week', width: 16, numeric: true },
  { key: 'sessionDuration', header: 'Session Duration (min)', width: 24, numeric: true },
  { key: 'createdAt', header: 'Created At', width: 28 },
  // Appended last so existing workbooks keep their column order.
  { key: 'focusAreas', header: 'Focus Areas', width: 34 },
];

// Serialise writes so two simultaneous requests can never clobber the workbook.
let writeQueue = Promise.resolve();

function withWriteLock(task) {
  const result = writeQueue.then(task);
  writeQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/** FP-000001, FP-000002, ... */
function formatUserId(sequence) {
  return `${ID_PREFIX}${String(sequence).padStart(ID_PAD, '0')}`;
}

/** Next free sequence number, derived from the IDs already in the sheet. */
function nextSequence(users) {
  let max = 0;
  for (const user of users) {
    const match = /^FP-(\d+)$/.exec(user.userId);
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

/** Return the data sheet, creating it (with a styled header row) if needed. */
function ensureWorksheet(workbook) {
  let sheet = workbook.getWorksheet(SHEET_NAME);
  if (!sheet) {
    sheet = workbook.addWorksheet(SHEET_NAME);
  }
  // Keep widths + the header row in sync with HEADERS, so columns introduced
  // after a workbook was first created still get their header.
  HEADERS.forEach((col, index) => {
    sheet.getColumn(index + 1).width = col.width;
    sheet.getRow(1).getCell(index + 1).value = col.header;
  });
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).alignment = { vertical: 'middle' };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  return sheet;
}

/** Read every data row (skipping the header) into plain objects. */
function readUsers(sheet) {
  const users = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // header row
    const record = {};
    HEADERS.forEach((col, index) => {
      const raw = row.getCell(index + 1).value;
      const text = raw === null || raw === undefined ? '' : String(raw);
      record[col.key] = col.numeric ? Number(text) || 0 : text;
    });
    if (record.userId) users.push(record);
  });
  return users;
}

/** List all stored users. */
export async function listUsers() {
  const workbook = await loadWorkbook();
  const sheet = workbook.getWorksheet(SHEET_NAME);
  return sheet ? readUsers(sheet) : [];
}

/**
 * Append a new user to the workbook and return the saved record (including its
 * freshly generated unique ID).
 */
export function addUser(input) {
  return withWriteLock(async () => {
    const workbook = await loadWorkbook();
    const sheet = ensureWorksheet(workbook);

    const userId = formatUserId(nextSequence(readUsers(sheet)));
    const record = {
      userId,
      fullName: input.fullName,
      motivation: input.motivation,
      experienceLevel: input.experienceLevel,
      activityLevel: input.activityLevel,
      daysPerWeek: input.daysPerWeek,
      sessionDuration: input.sessionDuration,
      createdAt: new Date().toISOString(),
      focusAreas: Array.isArray(input.focusAreas) ? input.focusAreas.join(', ') : '',
    };

    // Write positionally (in HEADERS order). Column "keys" are not persisted in
    // the .xlsx format, so object-based rows would mis-map on later appends.
    sheet.addRow(HEADERS.map((col) => record[col.key]));
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await workbook.xlsx.writeFile(USERS_FILE);
    return record;
  });
}
