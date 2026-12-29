import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, durationMs?: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLES: Record<
  ToastVariant,
  { container: string; iconColor: string; Icon: typeof Info }
> = {
  success: {
    container: 'bg-crisp-white border-badge-emerald-ink/25 text-charcoal-purple',
    iconColor: 'text-badge-emerald-ink',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-crisp-white border-error/30 text-charcoal-purple',
    iconColor: 'text-error',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-crisp-white border-champagne-gold text-charcoal-purple',
    iconColor: 'text-badge-amber-ink',
    Icon: ShieldAlert,
  },
  info: {
    container: 'bg-crisp-white border-primary-tonal-border text-charcoal-purple',
    iconColor: 'text-royal-amethyst',
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef<number>(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info', durationMs = 4000) => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, variant, message }]);

      const timerId = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timerId);
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-[60] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.variant];
          const IconComponent = style.Icon;
          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto animate-toast-in flex items-start gap-2.5 px-3.5 py-3 rounded-xl border shadow-velvet-dropdown ${style.container}`}
            >
              <IconComponent className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} />
              <p className="text-sm leading-5 flex-1 text-charcoal-purple">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="text-slate-purple hover:text-charcoal-purple rounded-md p-0.5 transition-colors duration-100 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast harus digunakan di dalam ToastProvider.');
  }
  return context;
}
