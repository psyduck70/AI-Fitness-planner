// ---------------------------------------------------------------------------
// Thin fetch wrapper around the backend REST API.
//
// The base URL comes from VITE_API_URL (see .env.example) and falls back to the
// local development server so the app works without any extra setup.
// ---------------------------------------------------------------------------

import type { OnboardingSubmission, UserRecord } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5001/api';

/** Error thrown when the API responds with a non-2xx status. */
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    // Network-level failure (server down, CORS blocked, offline, ...).
    throw new ApiError('Could not reach the server. Is the backend running?', 0);
  }

  const data = (await res.json().catch(() => null)) as { message?: string } | null;
  if (!res.ok) {
    throw new ApiError(data?.message ?? `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

/** Submit the onboarding questionnaire; returns the saved user + unique ID. */
export function createUser(payload: OnboardingSubmission) {
  return request<{ message: string; userId: string; user: UserRecord }>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** List every stored user (used to preview the Excel-backed records). */
export function listUsers() {
  return request<{ count: number; users: UserRecord[] }>('/users');
}
