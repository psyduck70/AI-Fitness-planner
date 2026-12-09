// ---------------------------------------------------------------------------
// Toast notifications: success / error / info feedback.
// ---------------------------------------------------------------------------

import { useApp } from '../context/AppContext';
import { AlertIcon, CheckCircleIcon, CloseIcon, InfoIcon } from './Icons';

export function Toaster() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`} onClick={() => dismissToast(t.id)}>
          <span className="toast-icon" aria-hidden="true">
            {t.type === 'success' ? (
              <CheckCircleIcon size={16} />
            ) : t.type === 'error' ? (
              <AlertIcon size={16} />
            ) : (
              <InfoIcon size={16} />
            )}
          </span>
          <span className="toast-text">{t.message}</span>
          <span className="toast-close" aria-hidden="true">
            <CloseIcon size={14} />
          </span>
        </div>
      ))}
    </div>
  );
}
