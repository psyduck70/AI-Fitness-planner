// ---------------------------------------------------------------------------
// Authentication context: restores session from HTTP-only cookie via /api/auth/me,
// tracks Firebase Auth readiness via onAuthStateChanged, and supports Google
// Sign-In backed by server-verified Firebase ID tokens.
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
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  ensureCsrfToken,
  getCurrentUser,
  login as apiLogin,
  loginWithFirebaseToken,
  logout as apiLogout,
  signup as apiSignup,
} from '../api/client';
import { auth, googleProvider } from '../firebase';
import type { AuthUser, LoginPayload, SignupPayload } from '../types';

export class FirebaseSignInError extends Error {
  code: string;
  domain?: string;

  constructor(message: string, code: string, domain?: string) {
    super(message);
    this.name = 'FirebaseSignInError';
    this.code = code;
    this.domain = domain;
  }
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  firebaseUser: FirebaseUser | null;
  firebaseReady: boolean;
  signup: (payload: SignupPayload) => Promise<AuthUser>;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  loginWithGoogle: (rememberMe?: boolean) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toFirebaseSignInError(err: unknown): FirebaseSignInError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new FirebaseSignInError('Google sign-in was cancelled before completing.', code);
  }
  if (code === 'auth/popup-blocked') {
    return new FirebaseSignInError(
      'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.',
      code,
    );
  }
  if (code === 'auth/operation-not-allowed') {
    return new FirebaseSignInError(
      'Google Sign-In is not enabled in Firebase Authentication > Sign-in method for project ai-fitness-planner-abb9a.',
      code,
    );
  }
  if (code === 'auth/unauthorized-domain') {
    return new FirebaseSignInError(
      `This domain (${host}) is not yet authorized in Firebase Console > Authentication > Settings > Authorized domains.`,
      code,
      host,
    );
  }
  return new FirebaseSignInError(
    err instanceof Error ? err.message : 'Unable to sign in with Google right now.',
    code || 'auth/unknown',
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const data = await getCurrentUser();
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await ensureCsrfToken();
        const data = await getCurrentUser();
        if (active) setUser(data.user);
      } catch {
        // If cookie session is absent but Firebase user is already authenticated, sync session automatically.
        if (auth.currentUser) {
          try {
            const idToken = await auth.currentUser.getIdToken();
            const fbRes = await loginWithFirebaseToken(idToken, true);
            if (active) {
              setUser(fbRes.user);
              return;
            }
          } catch {
            // Fall through to signed-out state.
          }
        }
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signup = useCallback(async (payload: SignupPayload) => {
    const res = await apiSignup(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await apiLogin(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (rememberMe = true) => {
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const idToken = await credential.user.getIdToken();
      const res = await loginWithFirebaseToken(idToken, rememberMe);
      setFirebaseUser(credential.user);
      setUser(res.user);
      return res.user;
    } catch (err) {
      throw toFirebaseSignInError(err);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await Promise.allSettled([apiLogout(), signOut(auth)]);
    } finally {
      setFirebaseUser(null);
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      firebaseUser,
      firebaseReady,
      signup,
      login,
      loginWithGoogle,
      logout,
      refreshUser,
    }),
    [user, loading, firebaseUser, firebaseReady, signup, login, loginWithGoogle, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Optional variant used by AppProvider so standalone unit tests keep working. */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
