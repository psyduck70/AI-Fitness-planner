// ---------------------------------------------------------------------------
// Split-screen authentication layout styled in FitPlanner's warm ivory and
// forest green wellness studio aesthetic.
// ---------------------------------------------------------------------------

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import wellnessHeroImg from '../assets/images/wellness_auth_hero.jpg';
import { BrandMark, CheckIcon } from './Icons';
import { ThemeToggle } from './ThemeToggle';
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
    description: 'Explore 25+ guided exercises with front and back anatomical muscle maps.',
  },
  {
    title: 'AI Coaching & Progress Tracking',
    description: 'Discover matched movements, log sessions, and review weekly consistency.',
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
              <span className="brand-logo">
                <BrandMark size={19} />
              </span>
              <span className="brand-name">FitPlanner</span>
            </Link>
            <ThemeToggle compactOnMobile={false} />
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

      <aside className="auth-right" aria-label="FitPlanner studio overview">
        <div className="auth-hero-frame">
          {!imgFailed ? (
            <img
              src={wellnessHeroImg}
              alt="Sunlit wellness and fitness studio with warm oak flooring, olive tree, cork mat, and matte forest green kettlebells"
              className="auth-hero-img"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="auth-hero-fallback" aria-hidden="true">
              <BrandMark size={64} />
            </div>
          )}
          <div className="auth-hero-scrim" />

          <div className="auth-hero-content">
            <span className="auth-hero-kicker">FitPlanner Wellness Studio</span>
            <h2 className="auth-hero-heading">Move with clarity every week.</h2>
            <p className="auth-hero-sub">
              Plan smarter. Train intentionally. Track lasting consistency.
            </p>

            <ul className="auth-benefits">
              {BENEFITS.map((item) => (
                <li key={item.title} className="auth-benefit-item">
                  <span className="auth-benefit-check" aria-hidden="true">
                    <CheckIcon size={14} />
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
