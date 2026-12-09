// ---------------------------------------------------------------------------
// Fetch wrapper around the backend REST API with HTTP-only cookie credentials
// and automatic double-submit CSRF token handling.
// ---------------------------------------------------------------------------

import type {
  AuthUser,
  ChatResponsePayload,
  ChatRole,
  ExerciseFinderRequest,
  ExerciseFinderResponse,
  FitnessStatePayload,
  LoginPayload,
  OnboardingSubmission,
  Preferences,
  ResetPasswordPayload,
  SignupPayload,
  UserRecord,
} from '../types';

function resolveBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return '/api';
  // Ignore legacy localhost:5001 config when served from the unified Express server or hosted preview.
  if (/^https?:\/\/(localhost|127\.0\.0\.1):5001(\/|$)/i.test(configured)) {
    return '/api';
  }
  if (
    typeof window !== 'undefined' &&
    !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)
  ) {
    return '/api';
  }
  return configured;
}

const BASE_URL = resolveBaseUrl();

let inMemoryCsrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;

/** Error thrown when the API responds with a non-2xx status. */
export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length));
      } catch {
        return trimmed.slice(prefix.length);
      }
    }
  }
  return null;
}

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const fromCookie = readCookie('fitplanner_csrf');
    if (fromCookie) {
      inMemoryCsrfToken = fromCookie;
      return fromCookie;
    }
    if (inMemoryCsrfToken) return inMemoryCsrfToken;
  }

  if (!csrfPromise || forceRefresh) {
    csrfPromise = fetch(`${BASE_URL}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { csrfToken?: string } | null;
        if (data?.csrfToken) {
          inMemoryCsrfToken = data.csrfToken;
          return data.csrfToken;
        }
        return '';
      })
      .catch(() => '')
      .finally(() => {
        csrfPromise = null;
      });
  }

  return csrfPromise;
}

async function request<T>(path: string, options: RequestInit = {}, retriedCsrf = false): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (isMutation) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      method,
      credentials: 'include',
      headers,
    });
  } catch {
    throw new ApiError('Could not reach the server. Please check your connection.', 0);
  }

  const data = (await res.json().catch(() => null)) as {
    message?: string;
    error?: string;
    csrfToken?: string;
  } | null;

  if (data?.csrfToken) {
    inMemoryCsrfToken = data.csrfToken;
  }

  if ((res.status === 403 || res.status === 419) && data?.error === 'InvalidCsrfToken' && !retriedCsrf) {
    await ensureCsrfToken(true);
    return request<T>(path, options, true);
  }

  if (!res.ok) {
    throw new ApiError(data?.message ?? `Request failed (${res.status})`, res.status, data?.error);
  }

  if (!data || typeof data !== 'object') {
    throw new ApiError(
      'Received an unexpected response from the server. Please refresh and try again.',
      502,
      'InvalidJsonResponse',
    );
  }

  return data as T;
}

// ---------------------------------------------------------------------------
// Authentication API
// ---------------------------------------------------------------------------

export function getCurrentUser() {
  return request<{ user: AuthUser; csrfToken?: string }>('/auth/me');
}

export function signup(payload: SignupPayload) {
  return request<{ message: string; user: AuthUser; csrfToken?: string }>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function login(payload: LoginPayload) {
  return request<{ message: string; user: AuthUser; csrfToken?: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithFirebaseToken(idToken: string, rememberMe = true) {
  return request<{ message: string; user: AuthUser; csrfToken?: string }>('/auth/firebase', {
    method: 'POST',
    body: JSON.stringify({ idToken, rememberMe }),
  });
}

export function logout() {
  return request<{ message: string }>('/auth/logout', {
    method: 'POST',
  });
}

export function forgotPassword(email: string) {
  return request<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(payload: ResetPasswordPayload) {
  return request<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Authenticated Fitness & Onboarding API
// ---------------------------------------------------------------------------

export function getFitnessData() {
  return request<FitnessStatePayload>('/fitness');
}

export function saveFitnessData(payload: FitnessStatePayload) {
  return request<FitnessStatePayload>('/fitness', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function generateAiPlan(preferences?: Preferences) {
  return request<FitnessStatePayload>('/fitness/generate', {
    method: 'POST',
    body: JSON.stringify(preferences ? { preferences } : {}),
  });
}

/** Submit the onboarding questionnaire for the authenticated user. */
export function createUser(payload: OnboardingSubmission) {
  return request<{
    message: string;
    userId: string;
    user: UserRecord;
    fitness?: FitnessStatePayload;
  }>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** List the authenticated user's own onboarding record. */
export function listUsers() {
  return request<{ count: number; users: UserRecord[] }>('/users');
}

// ---------------------------------------------------------------------------
// FitPlanner AI Assistant Chatbot API
// ---------------------------------------------------------------------------

export function sendChatMessage(
  message: string,
  history: Array<{ role: ChatRole; text: string }>,
) {
  return request<ChatResponsePayload>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, history }),
  });
}

export function findExercisesWithAI(payload: ExerciseFinderRequest) {
  return request<ExerciseFinderResponse>('/exercises/find', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

