// ---------------------------------------------------------------------------
// Client-side email & password validation helpers (mirrored on the backend).
// ---------------------------------------------------------------------------

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface PasswordChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export interface PasswordStrength {
  checks: PasswordChecks;
  score: number; // 0..5
  label: 'Too weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  tone: 'red' | 'amber' | 'blue' | 'green';
  isValid: boolean;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

export function evaluatePassword(password: string): PasswordStrength {
  const checks: PasswordChecks = {
    minLength: password.length >= 12,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const score = Object.values(checks).filter(Boolean).length;
  const isValid = score === 5 && password.length <= 128;

  if (!password || score <= 1) {
    return { checks, score, label: 'Too weak', tone: 'red', isValid };
  }
  if (score === 2) {
    return { checks, score, label: 'Weak', tone: 'red', isValid };
  }
  if (score === 3) {
    return { checks, score, label: 'Fair', tone: 'amber', isValid };
  }
  if (score === 4) {
    return { checks, score, label: 'Good', tone: 'blue', isValid };
  }
  return { checks, score, label: 'Strong', tone: 'green', isValid };
}

export function getInitials(fullName?: string): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
