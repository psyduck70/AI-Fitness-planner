// ---------------------------------------------------------------------------
// Route guards protecting private dashboard pages and redirecting signed-in
// users away from authentication pages.
// ---------------------------------------------------------------------------

import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function AuthLoadingScreen() {
  return (
    <div className="auth-loading-screen" role="status" aria-live="polite">
      <div className="auth-loading-card">
        <span className="brand-logo">FP</span>
        <p className="auth-loading-text">Restoring your FitPlanner workspace…</p>
      </div>
    </div>
  );
}

/** Requires an authenticated session; redirects guests to /login and un-onboarded users to /get-started. */
export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!user.onboardingCompleted && location.pathname !== '/get-started') {
    return <Navigate to="/get-started" replace />;
  }

  return <Outlet />;
}

/** Guest-only routes (/login, /signup, etc.); redirects signed-in users away. */
export function GuestOnlyRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (user) {
    return <Navigate to={user.onboardingCompleted ? '/' : '/get-started'} replace />;
  }

  return <Outlet />;
}
