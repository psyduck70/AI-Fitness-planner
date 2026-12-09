// ---------------------------------------------------------------------------
// Studio Theme Toggle Button: Warm Ivory <-> Sleek Dark Studio.
// ---------------------------------------------------------------------------

import { useOptionalTheme } from '../context/ThemeContext';
import { MoonIcon, SunIcon } from './Icons';

export function ThemeToggle({ compactOnMobile = true }: { compactOnMobile?: boolean }) {
  const ctx = useOptionalTheme();
  if (!ctx) return null;

  const { isDark, toggleTheme } = ctx;
  const label = isDark ? 'Switch to warm ivory theme' : 'Switch to dark studio theme';

  return (
    <button
      type="button"
      className={`theme-toggle-btn${isDark ? ' theme-toggle-btn-dark' : ''}${compactOnMobile ? ' theme-toggle-compact' : ''}`}
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={label}
      title={label}
    >
      <span className="theme-toggle-icon" aria-hidden="true">
        {isDark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
      </span>
      <span className="theme-toggle-label">{isDark ? 'Ivory' : 'Dark'}</span>
    </button>
  );
}
