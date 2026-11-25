import { t } from '../lib/i18n';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  variant?: ToastVariant;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastRecord extends Required<Pick<ToastOptions, 'title' | 'duration'>> {
  id: number;
  variant: ToastVariant;
  message?: string;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => number;
  dismissToast: (id: number) => void;
  success: (title: string, message?: string) => number;
  error: (title: string, message?: string) => number;
  warning: (title: string, message?: string) => number;
  info: (title: string, message?: string) => number;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_ICON: Record<ToastVariant, string> = {
  success: '✓',
  error: '!',
  warning: '!',
  info: 'i',
};

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastRecord;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, toast.duration);

    return () => window.clearTimeout(timer);
  }, [toast.id, toast.duration, onDismiss]);

  return (
    <div className={`toast toast-${toast.variant}`} role="status">
      <span className="alert-icon" aria-hidden="true">
        <span>{VARIANT_ICON[toast.variant]}</span>
      </span>
      <div className="toast-body">
        <strong>{toast.title}</strong>
        {toast.message ? <p>{toast.message}</p> : null}
      </div>
      <button
        type="button"
        className="toast-close"
        onClick={() => onDismiss(toast.id)}
        aria-label={t("အကြောင်းကြားချက် ပိတ်ရန်")}
      >
        ×
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const nextId = useRefValue(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((options: ToastOptions): number => {
    const id = nextId.increment();
    const toast: ToastRecord = {
      id,
      variant: options.variant ?? 'info',
      title: options.title,
      ...(options.message ? { message: options.message } : {}),
      duration: options.duration ?? 5500,
    };

    setToasts((current) => [...current.slice(-4), toast]);
    return id;
  }, [nextId]);

  const success = useCallback(
    (title: string, message?: string) =>
      showToast({ variant: 'success', title, message }),
    [showToast],
  );
  const error = useCallback(
    (title: string, message?: string) =>
      showToast({ variant: 'error', title, message, duration: 7000 }),
    [showToast],
  );
  const warning = useCallback(
    (title: string, message?: string) =>
      showToast({ variant: 'warning', title, message }),
    [showToast],
  );
  const info = useCallback(
    (title: string, message?: string) =>
      showToast({ variant: 'info', title, message }),
    [showToast],
  );

  const value = useMemo(
    () => ({ showToast, dismissToast, success, error, warning, info }),
    [showToast, dismissToast, success, error, warning, info],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Tiny mutable counter that keeps a stable identity across renders. */
function useRefValue(initial: number) {
  const ref = useMemo(() => ({ value: initial }), [initial]);
  return useMemo(
    () => ({
      increment(): number {
        ref.value += 1;
        return ref.value;
      },
    }),
    [ref],
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used inside a ToastProvider.');
  }
  return context;
}
