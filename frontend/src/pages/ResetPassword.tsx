// ---------------------------------------------------------------------------
// Reset Password page: consumes a time-limited token and updates the user's
// password securely on the backend.
// ---------------------------------------------------------------------------

import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../api/client';
import { AuthLayout } from '../components/AuthLayout';
import { Toaster } from '../components/Toaster';
import { useApp } from '../context/AppContext';
import { evaluatePassword } from '../utils/password';

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useApp();

  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const strength = evaluatePassword(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!token.trim()) {
      setError('A valid password reset token is required.');
      return;
    }
    if (!strength.isValid) {
      setError('Please choose a password that meets all security requirements.');
      return;
    }
    if (!passwordsMatch) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPassword({
        token: token.trim(),
        password,
        confirmPassword,
      });
      pushToast('success', res.message);
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter a strong password to regain access to your FitPlanner account."
      footer={
        <span>
          Back to{' '}
          <Link to="/login" className="auth-link">
            Sign In
          </Link>
        </span>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="form-error auth-alert" role="alert">
            {error}
          </div>
        )}

        {!searchParams.get('token') && (
          <label className="field">
            <span className="field-label">Reset Token</span>
            <input
              type="text"
              className="input auth-input"
              placeholder="Paste your 64-character reset token"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
        )}

        <div className="field">
          <label htmlFor="reset-password" className="field-label">
            New Password
          </label>
          <div className="auth-password-wrap">
            <input
              id="reset-password"
              type={showPassword ? 'text' : 'password'}
              className="input auth-input auth-input-pw"
              placeholder="Minimum 12 characters"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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

          <div className="pw-meter" aria-live="polite">
            <div className="pw-meter-bar">
              <div
                className={`pw-meter-fill pw-tone-${strength.tone}`}
                style={{ width: `${(strength.score / 5) * 100}%` }}
              />
            </div>
            <span className={`pw-meter-label pw-text-${strength.tone}`}>
              {password ? `Strength: ${strength.label}` : 'Strength: Enter a password'}
            </span>
          </div>
        </div>

        <label className="field">
          <span className="field-label">Confirm New Password</span>
          <input
            type={showPassword ? 'text' : 'password'}
            className="input auth-input"
            placeholder="Re-enter your new password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </label>

        <button
          type="submit"
          className="btn btn-primary btn-md btn-full auth-submit"
          disabled={submitting}
        >
          {submitting ? 'Updating Password…' : 'Reset Password'}
        </button>
      </form>
      <Toaster />
    </AuthLayout>
  );
}
