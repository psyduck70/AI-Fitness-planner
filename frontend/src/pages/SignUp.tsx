// ---------------------------------------------------------------------------
// Sign Up page: registers a new FitPlanner account with strict client + server
// validation, password strength meter, and automatic onboarding redirect.
// ---------------------------------------------------------------------------

import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import {
  extractUnauthorizedDomain,
  GoogleSignInButton,
} from '../components/GoogleSignInButton';
import { Toaster } from '../components/Toaster';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { evaluatePassword, isValidEmail } from '../utils/password';

export function SignUp() {
  const navigate = useNavigate();
  const { signup, loginWithGoogle } = useAuth();
  const { pushToast } = useApp();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [unauthorizedDomain, setUnauthorizedDomain] = useState('');

  const strength = evaluatePassword(password);
  const trimmedName = fullName.trim();
  const emailValid = isValidEmail(email);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const nameError =
    touched.fullName && trimmedName.length < 2
      ? 'Please enter your full name (at least 2 characters).'
      : '';
  const emailError =
    touched.email && !emailValid ? 'Please enter a valid email address.' : '';
  const confirmError =
    touched.confirmPassword && confirmPassword.length > 0 && !passwordsMatch
      ? 'Passwords do not match.'
      : touched.confirmPassword && confirmPassword.length === 0
        ? 'Please confirm your password.'
        : '';

  const markTouched = (field: string) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({
      fullName: true,
      email: true,
      password: true,
      confirmPassword: true,
      terms: true,
    });
    setFormError('');

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setFormError('Full name must be between 2 and 60 characters.');
      return;
    }
    if (!emailValid) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!strength.isValid) {
      setFormError('Please choose a stronger password that meets all requirements.');
      return;
    }
    if (!passwordsMatch) {
      setFormError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setFormError('Please accept the Terms and Conditions to continue.');
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        fullName: trimmedName,
        email: email.trim(),
        password,
        confirmPassword,
        acceptedTerms,
      });
      pushToast('success', 'Account created! Let’s personalize your workout plan.');
      navigate('/get-started', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create your account.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignUp() {
    setFormError('');
    setUnauthorizedDomain('');
    setGoogleSubmitting(true);
    try {
      const user = await loginWithGoogle(true);
      pushToast('success', `Welcome, ${user.fullName.split(' ')[0]}!`);
      if (!user.onboardingCompleted) {
        navigate('/get-started', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to continue with Google.';
      setFormError(msg);
      setUnauthorizedDomain(extractUnauthorizedDomain(err));
    } finally {
      setGoogleSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up your personal FitPlanner profile to save your weekly plans and progress."
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" className="auth-link">
            Sign in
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
          <span className="field-label">Full Name</span>
          <input
            type="text"
            className={`input auth-input${nameError ? ' auth-input-invalid' : ''}`}
            placeholder="Alex Carter"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            onBlur={() => markTouched('fullName')}
          />
          {nameError && <span className="auth-field-error">{nameError}</span>}
        </label>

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
            onBlur={() => markTouched('email')}
          />
          {emailError && <span className="auth-field-error">{emailError}</span>}
        </label>

        <div className="field">
          <label htmlFor="signup-password" className="field-label">
            Password
          </label>
          <div className="auth-password-wrap">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              className="input auth-input auth-input-pw"
              placeholder="Minimum 12 characters"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => markTouched('password')}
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

          <ul className="pw-rules" aria-label="Password requirements">
            <li className={strength.checks.minLength ? 'pw-rule-ok' : ''}>
              <span>{strength.checks.minLength ? '✓' : '○'}</span> At least 12 characters
            </li>
            <li className={strength.checks.hasUpper ? 'pw-rule-ok' : ''}>
              <span>{strength.checks.hasUpper ? '✓' : '○'}</span> One uppercase letter
            </li>
            <li className={strength.checks.hasLower ? 'pw-rule-ok' : ''}>
              <span>{strength.checks.hasLower ? '✓' : '○'}</span> One lowercase letter
            </li>
            <li className={strength.checks.hasNumber ? 'pw-rule-ok' : ''}>
              <span>{strength.checks.hasNumber ? '✓' : '○'}</span> One number
            </li>
            <li className={strength.checks.hasSpecial ? 'pw-rule-ok' : ''}>
              <span>{strength.checks.hasSpecial ? '✓' : '○'}</span> One special character
            </li>
          </ul>
        </div>

        <div className="field">
          <label htmlFor="signup-confirm-password" className="field-label">
            Confirm Password
          </label>
          <div className="auth-password-wrap">
            <input
              id="signup-confirm-password"
              type={showConfirm ? 'text' : 'password'}
              className={`input auth-input auth-input-pw${confirmError ? ' auth-input-invalid' : ''}`}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onBlur={() => markTouched('confirmPassword')}
            />
            <button
              type="button"
              className="auth-pw-toggle"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              aria-pressed={showConfirm}
            >
              {showConfirm ? 'Hide' : 'Show'}
            </button>
          </div>
          {confirmError && <span className="auth-field-error">{confirmError}</span>}
          {!confirmError && confirmPassword.length > 0 && passwordsMatch && (
            <span className="auth-field-ok">Passwords match</span>
          )}
        </div>

        <label className="auth-checkbox">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
          />
          <span>I agree to the FitPlanner Terms and Conditions and Privacy Policy.</span>
        </label>

        <button
          type="submit"
          className="btn btn-primary btn-md btn-full auth-submit"
          disabled={submitting || googleSubmitting}
        >
          {submitting ? 'Creating Account…' : 'Create Account'}
        </button>

        <GoogleSignInButton
          disabled={submitting}
          loading={googleSubmitting}
          unauthorizedDomain={unauthorizedDomain}
          onClick={handleGoogleSignUp}
        />
      </form>
      <Toaster />
    </AuthLayout>
  );
}
