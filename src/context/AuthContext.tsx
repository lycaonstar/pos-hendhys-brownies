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
import { loginWithPin } from '../services/authService';
import type {
  AuthenticatedUser,
  AuthSession,
  LoginPinRequest,
  LoginPinResult,
} from '../types/auth';
import { useSettings } from './SettingsContext';
import { useToast } from './ToastContext';

const SESSION_STORAGE_KEY = 'hendhys_pos_auth_session';
const LAST_ACTIVITY_KEY = 'hendhys_pos_last_activity';
export const SUPERVISOR_AUTOLOCK_MS = 5 * 60 * 1000;

interface AuthContextValue {
  user: AuthenticatedUser | null;
  session: AuthSession | null;
  isAuthenticated: boolean;
  supervisorIdleRemainingSec: number | null;
  login: (request: LoginPinRequest) => Promise<LoginPinResult>;
  logout: (reason?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.id) return null;

    if (parsed.user.role === 'supervisor') {
      const lastActivityRaw = window.sessionStorage.getItem(LAST_ACTIVITY_KEY);
      const lastActivity = lastActivityRaw ? Number(lastActivityRaw) : Date.now();
      if (!Number.isFinite(lastActivity) || Date.now() - lastActivity >= SUPERVISOR_AUTOLOCK_MS) {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        window.sessionStorage.removeItem(LAST_ACTIVITY_KEY);
        return null;
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: AuthSession): void {
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    window.sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
  } catch {
    // Abaikan error akses storage
  }
}

function clearSessionStorage(): void {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(LAST_ACTIVITY_KEY);
  } catch {
    // Abaikan error akses storage
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const { settings } = useSettings();
  const autoLockMinutes = Math.max(1, settings.supervisorAutoLockMinutes || 5);
  const autoLockMs = autoLockMinutes * 60 * 1000;

  const [session, setSession] = useState<AuthSession | null>(() => readStoredSession());
  const [supervisorIdleRemainingSec, setSupervisorIdleRemainingSec] = useState<number | null>(() => {
    const initial = readStoredSession();
    return initial?.user.role === 'supervisor'
      ? Math.ceil(autoLockMs / 1000)
      : null;
  });

  const lastActivityRef = useRef<number>(Date.now());
  const lastThrottleWriteRef = useRef<number>(0);

  const logout = useCallback(
    (reason?: string) => {
      clearSessionStorage();
      setSession(null);
      setSupervisorIdleRemainingSec(null);
      if (reason) {
        showToast(reason, 'warning', 5000);
      }
    },
    [showToast],
  );

  const login = useCallback(async (request: LoginPinRequest): Promise<LoginPinResult> => {
    const result = await loginWithPin(request);
    if (result.ok) {
      const now = Date.now();
      lastActivityRef.current = now;
      lastThrottleWriteRef.current = now;
      saveSession(result.session);
      setSession(result.session);
      setSupervisorIdleRemainingSec(
        result.session.user.role === 'supervisor'
          ? Math.ceil(autoLockMs / 1000)
          : null,
      );
    }
    return result;
  }, [autoLockMs]);

  // Auto-lock otomatis khusus role supervisor sesuai pengaturan tanpa aktivitas
  useEffect(() => {
    if (session?.user.role !== 'supervisor') {
      setSupervisorIdleRemainingSec(null);
      return;
    }

    const storedLastActivity = Number(window.sessionStorage.getItem(LAST_ACTIVITY_KEY));
    lastActivityRef.current =
      Number.isFinite(storedLastActivity) && storedLastActivity > 0
        ? storedLastActivity
        : Date.now();

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastThrottleWriteRef.current < 1000) return;
      lastThrottleWriteRef.current = now;
      lastActivityRef.current = now;
      try {
        window.sessionStorage.setItem(LAST_ACTIVITY_KEY, String(now));
      } catch {
        // Abaikan
      }
    };

    const events: ReadonlyArray<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'pointerdown',
      'scroll',
    ];

    events.forEach((eventName) => {
      window.addEventListener(eventName, recordActivity, { passive: true });
    });

    const intervalId = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remainingMs = autoLockMs - elapsed;
      if (remainingMs <= 0) {
        logout(`Sesi Supervisor dikunci otomatis setelah ${autoLockMinutes} menit tanpa aktivitas.`);
      } else {
        setSupervisorIdleRemainingSec(Math.ceil(remainingMs / 1000));
      }
    }, 1000);

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, recordActivity);
      });
      window.clearInterval(intervalId);
    };
  }, [session?.user.role, logout, autoLockMs, autoLockMinutes]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isAuthenticated: session !== null,
      supervisorIdleRemainingSec,
      login,
      logout,
    }),
    [session, supervisorIdleRemainingSec, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return context;
}
