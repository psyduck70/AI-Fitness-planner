// ---------------------------------------------------------------------------
// Toast notifications: success / error / info feedback.
// ---------------------------------------------------------------------------

import { useApp } from '../context/AppContext';

const ICONS: Record<string, string> = {
  success: '✅',
  error: '⚠️',
  info: 'ℹ️',
};

export function Toaster() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`} onClick={() => dismissToast(t.id)}>
          <span className="toast-icon">{ICONS[t.type]}</span>
          <span className="toast-text">{t.message}</span>
          <span className="toast-close">✕</span>
        </div>
      ))}
    </div>
  );
}
