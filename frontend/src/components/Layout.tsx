// ---------------------------------------------------------------------------
// App shell: fixed top navigation bar + page header + content outlet.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Toaster } from './Toaster';
import { FitnessChatbot } from './FitnessChatbot';
import { formatLong, todayISO } from '../utils/date';
import { getInitials } from '../utils/password';
import { GOALS, labelOf } from '../data/meta';

interface NavItem {
  to: string;
  label: string;
}

const NAV: NavItem[] = [
  { to: '/get-started', label: 'Get Started' },
  { to: '/', label: 'My Plan' },
  { to: '/library', label: 'Exercise Library' },
  { to: '/log', label: 'Workout Log' },
  { to: '/progress', label: 'Progress' },
];

function titleForPath(path: string): { title: string; subtitle: string } {
  switch (path) {
    case '/get-started':
      return { title: 'Get Started', subtitle: 'Answer a few questions to create your profile' };
    case '/library':
      return { title: 'Exercise Library', subtitle: 'Browse exercises and add them to your plan' };
    case '/log':
      return { title: 'Workout Log', subtitle: 'Record and review your completed workouts' };
    case '/progress':
      return { title: 'Progress', subtitle: 'Your activity summary and consistency' };
    default:
      return { title: 'My Plan', subtitle: 'Your personalized weekly schedule' };
  }
}

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { preferences, resetToSample, clearAll, pushToast } = useApp();
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { title, subtitle } = titleForPath(location.pathname);

  // Collapse the mobile menu whenever the route changes.
  useEffect(() => {
    setNavOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  // Close the profile menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  async function handleSignOut() {
    setMenuOpen(false);
    await logout();
    pushToast('info', 'You have been signed out.');
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topnav">
        <div className="topnav-inner">
          <Link to="/" className="brand" aria-label="FitPlanner home">
            <span className="brand-logo">FP</span>
            <span className="brand-name">FitPlanner</span>
          </Link>

          <button
            className="nav-toggle"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Toggle navigation"
            aria-expanded={navOpen}
          >
            ☰
          </button>

          <nav className={`nav${navOpen ? ' nav-open' : ''}`} aria-label="Main navigation">
            {NAV.filter((item) => item.to !== '/get-started' || !user?.onboardingCompleted).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="topnav-right">
            <div className="topbar-date">{formatLong(todayISO())}</div>
            <div className="profile" ref={menuRef}>
              <button
                className="avatar"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Open profile menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={user?.fullName || 'Account menu'}
              >
                {getInitials(user?.fullName)}
              </button>
              {menuOpen && (
                <div className="profile-menu" role="menu">
                  {user && (
                    <div className="profile-menu-head">
                      <span className="profile-menu-name">{user.fullName}</span>
                      <span className="profile-menu-email">{user.email}</span>
                    </div>
                  )}
                  <div className="profile-menu-head">
                    <span className="profile-menu-label">Current goal</span>
                    <span className="profile-menu-goal">{labelOf(GOALS, preferences.goal)}</span>
                  </div>
                  <button
                    className="profile-menu-item"
                    role="menuitem"
                    onClick={() => {
                      resetToSample();
                      setMenuOpen(false);
                    }}
                  >
                    Load sample data
                  </button>
                  <button
                    className="profile-menu-item profile-menu-danger"
                    role="menuitem"
                    onClick={() => {
                      clearAll();
                      setMenuOpen(false);
                    }}
                  >
                    Clear all data
                  </button>
                  <div className="profile-menu-divider" />
                  <button
                    className="profile-menu-item profile-menu-danger"
                    role="menuitem"
                    onClick={handleSignOut}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="content">
        <div className="page-header">
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <Outlet />
      </main>

      <Toaster />
      <FitnessChatbot />
    </div>
  );
}
