// ---------------------------------------------------------------------------
// Split-screen authentication layout matching FitPlanner's dark navy and
// electric blue visual system.
// ---------------------------------------------------------------------------

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import fitnessHeroImg from '../assets/images/fitness_auth_hero.jpg';
import { Modal } from './ui';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

const BENEFITS = [
  {
    title: 'Adaptive Weekly Plans',
    description: 'Build balanced training schedules tailored to your goals, days, and gear.',
  },
  {
    title: 'Interactive Muscle Targeting',
    description: 'Explore 20+ guided exercises with front and back anatomical muscle maps.',
  },
  {
    title: 'Personal Progress Tracking',
    description: 'Log every workout session and review consistency charts over time.',
  },
];

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  return (
    <div className="auth-shell">
      <div className="auth-left">
        <div className="auth-left-inner">
          <div className="auth-topbar">
            <Link to="/login" className="brand" aria-label="FitPlanner">
              <span className="brand-logo">FP</span>
              <span className="brand-name">FitPlanner</span>
            </Link>
          </div>

          <div className="auth-form-wrap">
            <header className="auth-header">
              <h1 className="auth-title">{title}</h1>
              <p className="auth-subtitle">{subtitle}</p>
            </header>

            {children}

            {footer && <div className="auth-footer-links">{footer}</div>}
          </div>

          <footer className="auth-legal">
            <span>By continuing, you agree to our</span>
            <div className="auth-legal-actions">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => setLegalDoc('terms')}
              >
                Terms of Service
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => setLegalDoc('privacy')}
              >
                Privacy Policy
              </button>
            </div>
          </footer>
        </div>
      </div>

      <aside className="auth-right" aria-label="FitPlanner overview">
        <div className="auth-hero-frame">
          {!imgFailed ? (
            <img
              src={fitnessHeroImg}
              alt="Dark athletic strength training studio with dumbbells and kettlebells under blue lighting"
              className="auth-hero-img"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="auth-hero-fallback" aria-hidden="true">
              <svg viewBox="0 0 120 120" className="auth-fallback-svg">
                <rect x="18" y="48" width="12" height="24" rx="4" fill="currentColor" opacity="0.55" />
                <rect x="32" y="40" width="10" height="40" rx="4" fill="currentColor" />
                <rect x="42" y="56" width="36" height="8" rx="3" fill="currentColor" opacity="0.85" />
                <rect x="78" y="40" width="10" height="40" rx="4" fill="currentColor" />
                <rect x="90" y="48" width="12" height="24" rx="4" fill="currentColor" opacity="0.55" />
              </svg>
            </div>
          )}
          <div className="auth-hero-scrim" />

          <div className="auth-hero-content">
            <h2 className="auth-hero-heading">Your Fitness Journey Starts Here.</h2>
            <p className="auth-hero-sub">
              Plan smarter. Train better. Track your progress.
            </p>

            <ul className="auth-benefits">
              {BENEFITS.map((item) => (
                <li key={item.title} className="auth-benefit-item">
                  <span className="auth-benefit-check" aria-hidden="true">
                    ✓
                  </span>
                  <div>
                    <div className="auth-benefit-title">{item.title}</div>
                    <div className="auth-benefit-desc">{item.description}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      <Modal
        open={legalDoc !== null}
        onClose={() => setLegalDoc(null)}
        title={legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
      >
        {legalDoc === 'terms' ? (
          <div className="auth-legal-copy">
            <p>
              FitPlanner provides general workout planning, exercise reference information, and
              personal progress tracking tools. Workout suggestions are informational only and do not
              replace guidance from a qualified medical or fitness professional.
            </p>
            <p>
              You are responsible for keeping your account password confidential and ensuring your
              registration details are accurate. Accounts are strictly for personal, non-commercial
              use.
            </p>
          </div>
        ) : (
          <div className="auth-legal-copy">
            <p>
              FitPlanner stores your account profile (full name, email address, and encrypted
              password hash) alongside your personal fitness preferences, workout schedules, and
              training logs so your plan remains available across sessions.
            </p>
            <p>
              Passwords are protected with strong cryptographic hashing and never exposed to client
              responses. Your fitness data is isolated to your authenticated user ID and never
              shared with other users.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
