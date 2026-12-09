// ---------------------------------------------------------------------------
// App shell: top navigation bar (left brand, center 6 links, right AI shortcut
// + user profile menu) + page header + content outlet.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Toaster } from './Toaster';
import { FitnessChatbot } from './FitnessChatbot';
import { ThemeToggle } from './ThemeToggle';
import {
  BrandMark,
  CloseIcon,
  LogOutIcon,
  MenuIcon,
  SparklesIcon,
  UserIcon,
} from './Icons';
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
  { to: '/finder', label: 'AI Exercise Finder' },
  { to: '/log', label: 'Workout Log' },
  { to: '/progress', label: 'Progress' },
];

function titleForPath(path: string): { title: string; subtitle: string } | null {
  switch (path) {
    case '/':
    case '/get-started':
      return null;
    case '/library':
      return {
        title: 'Exercise Library',
        subtitle: 'Explore guided movements, anatomy maps, and add exercises directly to your week.',
      };
    case '/finder':
      return {
        title: 'AI Exercise Finder',
        subtitle: 'Describe what you want to train or select muscles below for tailored recommendations.',
      };
    case '/log':
      return {
        title: 'Workout Log',
        subtitle: 'Record completed sessions and review your training history.',
      };
    case '/progress':
      return {
        title: 'Progress & Insights',
        subtitle: 'Monitor weekly consistency, active minutes, and movement balance.',
      };
    default:
      return null;
  }
}

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { preferences, resetToSample, clearAll, pushToast, chatbotOpen, setChatbotOpen } = useApp();
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pageHeader = titleForPath(location.pathname);

  useEffect(() => {
    setNavOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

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
          <div className="topnav-left">
            <Link to="/" className="brand" aria-label="FitPlanner home">
              <span className="brand-logo">
                <BrandMark size={19} />
              </span>
              <span className="brand-name">FitPlanner</span>
            </Link>
          </div>

          <nav className={`nav${navOpen ? ' nav-open' : ''}`} aria-label="Main navigation">
            {NAV.map((item) => (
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
            <ThemeToggle />

            <button
              type="button"
              className={`ai-nav-btn${chatbotOpen ? ' ai-nav-btn-active' : ''}`}
              onClick={() => setChatbotOpen(!chatbotOpen)}
              aria-label="Open AI Assistant"
              title="Open AI Fitness Assistant"
            >
              <SparklesIcon size={15} />
              <span>AI Assistant</span>
            </button>

            <div className="profile" ref={menuRef}>
              <button
                type="button"
                className="avatar"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Open profile menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title={user?.fullName || 'Account menu'}
              >
                {user?.fullName ? (
                  <span className="avatar-initials">{getInitials(user.fullName)}</span>
                ) : (
                  <UserIcon size={17} />
                )}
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
                    <span className="profile-menu-label">Active goal</span>
                    <span className="profile-menu-goal">{labelOf(GOALS, preferences.goal)}</span>
                    <span className="profile-menu-date">{formatLong(todayISO())}</span>
                  </div>
                  <button
                    type="button"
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
                    type="button"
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
                    type="button"
                    className="profile-menu-item profile-menu-logout"
                    role="menuitem"
                    onClick={handleSignOut}
                  >
                    <LogOutIcon size={15} />
                    <span>Log out</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="nav-toggle"
              onClick={() => setNavOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={navOpen}
            >
              {navOpen ? <CloseIcon size={18} /> : <MenuIcon size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="content">
        {pageHeader && (
          <div className="page-header">
            <h1 className="page-title">{pageHeader.title}</h1>
            <p className="page-subtitle">{pageHeader.subtitle}</p>
          </div>
        )}
        <Outlet />
      </main>

      <Toaster />
      <FitnessChatbot />
    </div>
  );
}
