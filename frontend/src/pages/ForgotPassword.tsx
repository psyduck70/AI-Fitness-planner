// ---------------------------------------------------------------------------
// Forgot Password page: initiates a time-limited password reset request.
// ---------------------------------------------------------------------------

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../api/client';
import { AuthLayout } from '../components/AuthLayout';
import { isValidEmail } from '../utils/password';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await forgotPassword(email.trim());
      setSentMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process your request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email address associated with your FitPlanner account."
      footer={
        <span>
          Remembered your password?{' '}
          <Link to="/login" className="auth-link">
            Back to Sign In
          </Link>
        </span>
      }
    >
      {sentMessage ? (
        <div className="auth-status-card" role="status">
          <div className="auth-status-title">Check for your reset link</div>
          <p className="auth-status-body">{sentMessage}</p>
          <p className="auth-status-note">
            Reset links expire after 15 minutes and can only be used once. If you already have a
            reset token, continue on the{' '}
            <Link to="/reset-password" className="auth-link">
              Reset Password page
            </Link>
            .
          </p>
          <Link to="/login" className="btn btn-primary btn-md btn-full auth-submit">
            Return to Sign In
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="form-error auth-alert" role="alert">
              {error}
            </div>
          )}

          <label className="field">
            <span className="field-label">Email Address</span>
            <input
              type="email"
              className="input auth-input"
              placeholder="you@example.com"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <button
            type="submit"
            className="btn btn-primary btn-md btn-full auth-submit"
            disabled={submitting}
          >
            {submitting ? 'Sending Request…' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
