// ---------------------------------------------------------------------------
// Login page: authenticates existing users via backend HTTP-only session cookie
// and redirects to their personalized dashboard (or onboarding if incomplete).
// ---------------------------------------------------------------------------

import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import {
  extractUnauthorizedDomain,
  GoogleSignInButton,
} from '../components/GoogleSignInButton';
import { Toaster } from '../components/Toaster';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { isValidEmail } from '../utils/password';

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loginWithGoogle } = useAuth();
  const { pushToast } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [unauthorizedDomain, setUnauthorizedDomain] = useState('');

  const emailError =
    touched.email && !isValidEmail(email) ? 'Please enter a valid email address.' : '';
  const passwordError =
    touched.password && password.length === 0 ? 'Password is required.' : '';

  const fromState = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    setFormError('');

    if (!isValidEmail(email)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setFormError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({
        email: email.trim(),
        password,
        rememberMe,
      });
      pushToast('success', `Welcome back, ${user.fullName.split(' ')[0]}!`);
      if (!user.onboardingCompleted) {
        navigate('/get-started', { replace: true });
      } else if (fromState && fromState !== '/login' && fromState !== '/signup') {
        navigate(fromState, { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid email address or password.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setFormError('');
    setUnauthorizedDomain('');
    setGoogleSubmitting(true);
    try {
      const user = await loginWithGoogle(rememberMe);
      pushToast('success', `Welcome, ${user.fullName.split(' ')[0]}!`);
      if (!user.onboardingCompleted) {
        navigate('/get-started', { replace: true });
      } else if (fromState && fromState !== '/login' && fromState !== '/signup') {
        navigate(fromState, { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setFormError(msg);
      setUnauthorizedDomain(extractUnauthorizedDomain(err));
    } finally {
      setGoogleSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your weekly training schedule, exercise library, and logs."
      footer={
        <span>
          New to FitPlanner?{' '}
          <Link to="/signup" className="auth-link">
            Create an account
          </Link>
        </span>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="form-error auth-alert" role="alert">
            {formError}
          </div>
        )}

        <label className="field">
          <span className="field-label">Email Address</span>
          <input
            type="email"
            className={`input auth-input${emailError ? ' auth-input-invalid' : ''}`}
            placeholder="you@example.com"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
          />
          {emailError && <span className="auth-field-error">{emailError}</span>}
        </label>

        <div className="field">
          <div className="auth-label-row">
            <label htmlFor="login-password" className="field-label">
              Password
            </label>
            <Link to="/forgot-password" className="auth-inline-link">
              Forgot Password?
            </Link>
          </div>
          <div className="auth-password-wrap">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              className={`input auth-input auth-input-pw${passwordError ? ' auth-input-invalid' : ''}`}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            />
            <button
              type="button"
              className="auth-pw-toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {passwordError && <span className="auth-field-error">{passwordError}</span>}
        </div>

        <label className="auth-checkbox">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />
          <span>Remember me for 30 days</span>
        </label>

        <button
          type="submit"
          className="btn btn-primary btn-md btn-full auth-submit"
          disabled={submitting || googleSubmitting}
        >
          {submitting ? 'Signing In…' : 'Sign In'}
        </button>

        <GoogleSignInButton
          disabled={submitting}
          loading={googleSubmitting}
          unauthorizedDomain={unauthorizedDomain}
          onClick={handleGoogleSignIn}
        />
      </form>
      <Toaster />
    </AuthLayout>
  );
}
