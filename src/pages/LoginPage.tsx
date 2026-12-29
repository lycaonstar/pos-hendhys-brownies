import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Power, ShieldCheck } from 'lucide-react';
import { BrandShowcasePanel } from '../components/auth/BrandShowcasePanel';
import { PinDots } from '../components/auth/PinDots';
import { PinKeypad } from '../components/auth/PinKeypad';
import { UserSelectDropdown } from '../components/auth/UserSelectDropdown';
import { LoginInstallCard } from '../components/pwa/InstallAppBanner';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/PwaContext';
import { useShift } from '../context/ShiftContext';
import { useToast } from '../context/ToastContext';
import {
  getMockUsersByRole,
  getUserLockoutStatus,
  getUsersByRole,
  isMockAuthEnabled,
  PIN_LENGTH,
} from '../services/authService';
import type { PublicUserProfile, UserRole } from '../types/auth';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { isStandalone, isKioskMode, quitApp } = usePwa();
  const { hasOpenShift } = useShift();
  const { showToast } = useToast();

  const [role, setRole] = useState<UserRole>('cashier');
  const [users, setUsers] = useState<PublicUserProfile[]>(() => getMockUsersByRole('cashier'));
  const [selectedUserId, setSelectedUserId] = useState<string>(
    () => getMockUsersByRole('cashier')[0]?.id ?? '',
  );
  const [pin, setPin] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isErrorDots, setIsErrorDots] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [lockRemainingSec, setLockRemainingSec] = useState(0);

  const errorResetTimerRef = useRef<number | null>(null);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? users[0] ?? null,
    [users, selectedUserId],
  );

  const isSupervisor = role === 'supervisor';
  const hasActiveLock = lockRemainingSec > 0;
  const isLocked = hasActiveLock;

  const clearErrorResetTimer = useCallback(() => {
    if (errorResetTimerRef.current !== null) {
      window.clearTimeout(errorResetTimerRef.current);
      errorResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearErrorResetTimer();
  }, [clearErrorResetTimer]);

  // Sinkronisasi daftar pengguna saat mode API aktif
  useEffect(() => {
    let cancelled = false;
    if (isMockAuthEnabled) {
      const mockList = getMockUsersByRole(role);
      setUsers(mockList);
      setSelectedUserId(mockList[0]?.id ?? '');
      return;
    }

    getUsersByRole(role)
      .then((list) => {
        if (cancelled) return;
        setUsers(list);
        setSelectedUserId(list[0]?.id ?? '');
      })
      .catch(() => {
        if (cancelled) return;
        showToast('Gagal memuat daftar pengguna dari server.', 'error');
      });

    return () => {
      cancelled = true;
    };
  }, [role, showToast]);

  // Sinkronisasi status lockout per pengguna terpilih
  useEffect(() => {
    if (!selectedUser?.id) {
      setLockRemainingSec(0);
      return;
    }

    const syncLockout = () => {
      const status = getUserLockoutStatus(selectedUser.id);
      setLockRemainingSec(status.remainingLockSec);
      return status.remainingLockSec;
    };

    const initialRemaining = syncLockout();
    if (initialRemaining <= 0) return;

    const intervalId = window.setInterval(() => {
      const remaining = syncLockout();
      if (remaining <= 0) {
        setErrorMessage(null);
        window.clearInterval(intervalId);
      }
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [selectedUser?.id, hasActiveLock]);

  const handleTabChange = (nextRole: UserRole) => {
    if (nextRole === role) return;
    clearErrorResetTimer();
    setRole(nextRole);
    setPin('');
    setErrorMessage(null);
    setIsErrorDots(false);
    setIsShaking(false);
    setIsDropdownOpen(false);
  };

  const handleSelectUser = (user: PublicUserProfile) => {
    if (user.id === selectedUserId) return;
    clearErrorResetTimer();
    setSelectedUserId(user.id);
    setPin('');
    setErrorMessage(null);
    setIsErrorDots(false);
    setIsShaking(false);
  };

  const handleAppendDigit = useCallback(
    (digit: string) => {
      if (isSubmitting || isLocked) return;
      if (isErrorDots) return;
      setErrorMessage(null);
      setPin((prev) => (prev.length < PIN_LENGTH ? prev + digit : prev));
    },
    [isSubmitting, isLocked, isErrorDots],
  );

  const handleBackspace = useCallback(() => {
    if (isSubmitting || isLocked || isErrorDots) return;
    setErrorMessage(null);
    setPin((prev) => prev.slice(0, -1));
  }, [isSubmitting, isLocked, isErrorDots]);

  const handleClear = useCallback(() => {
    if (isSubmitting || isLocked) return;
    clearErrorResetTimer();
    setErrorMessage(null);
    setIsErrorDots(false);
    setIsShaking(false);
    setPin('');
  }, [isSubmitting, isLocked, clearErrorResetTimer]);

  const handleSubmit = useCallback(async () => {
    if (!selectedUser || pin.length !== PIN_LENGTH || isSubmitting || isLocked) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await login({
        userId: selectedUser.id,
        role,
        pin,
      });

      if (result.ok) {
        showToast(`Selamat datang, ${result.session.user.name}.`, 'success', 2500);
        const targetPath =
          result.session.user.role === 'supervisor'
            ? '/dashboard'
            : hasOpenShift
              ? '/kasir'
              : '/buka-shift';
        navigate(targetPath, { replace: true });
        return;
      }

      if (result.code === 'ACCOUNT_LOCKED') {
        setPin('');
        setIsErrorDots(false);
        setIsShaking(true);
        setErrorMessage(result.message);
        setLockRemainingSec(result.retryAfterSec);
        showToast(result.message, 'error', 4500);
        errorResetTimerRef.current = window.setTimeout(() => {
          setIsShaking(false);
        }, 400);
        return;
      }

      if (result.code === 'INVALID_PIN') {
        setIsErrorDots(true);
        setIsShaking(true);
        setErrorMessage(result.message);
        showToast(result.message, 'error', 3000);
        errorResetTimerRef.current = window.setTimeout(() => {
          setPin('');
          setIsErrorDots(false);
          setIsShaking(false);
        }, 400);
        return;
      }

      setErrorMessage(result.message);
      showToast(result.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedUser, pin, isSubmitting, isLocked, login, role, hasOpenShift, showToast, navigate]);

  // Dukungan penuh keyboard fisik tanpa bentrok dengan dropdown terbuka
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isDropdownOpen) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        handleAppendDigit(event.key);
        return;
      }

      if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Escape') {
        event.preventDefault();
        handleClear();
        return;
      }

      if (event.key === 'Enter' && pin.length === PIN_LENGTH && !isSubmitting && !isLocked) {
        event.preventDefault();
        void handleSubmit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isDropdownOpen,
    pin.length,
    isSubmitting,
    isLocked,
    handleAppendDigit,
    handleBackspace,
    handleClear,
    handleSubmit,
  ]);

  const handleForgotPin = () => {
    showToast(
      'Silakan minta Supervisor untuk mereset PIN Anda melalui menu Pengaturan > Pengguna & PIN.',
      'info',
      5000,
    );
  };

  const canSubmit = pin.length === PIN_LENGTH && !isSubmitting && !isLocked && Boolean(selectedUser);

  return (
    <main className="min-h-dvh lg:h-dvh lg:overflow-hidden grid grid-cols-1 lg:grid-cols-2 bg-lavender-mist">
      <BrandShowcasePanel />

      <section
        aria-label={isSupervisor ? 'Formulir Masuk Supervisor' : 'Formulir Masuk Kasir'}
        className="relative bg-lavender-mist lg:h-full lg:overflow-y-auto flex flex-col items-center justify-center gap-3 px-4 py-5 sm:px-6 lg:px-8 lg:py-4 tall:p-12"
      >
        {(isKioskMode || isStandalone) && (
          <div className="w-full max-w-[420px] lg:max-w-none flex justify-end lg:absolute lg:top-5 lg:right-6">
            <button
              type="button"
              onClick={quitApp}
              title="Tutup aplikasi POS dan kembali ke Desktop"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-crisp-white hover:bg-[#FFF1F2] text-slate-purple hover:text-[#BE123C] border border-subtle-divider hover:border-[#FECDD3] text-xs font-semibold shadow-sm transition-colors duration-100"
            >
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span>Tutup Aplikasi</span>
            </button>
          </div>
        )}
        <article className="w-full max-w-[420px] bg-crisp-white rounded-2xl p-5 sm:px-8 sm:py-6 tall:px-9 tall:py-9 border border-subtle-divider shadow-velvet-card flex flex-col gap-3.5 tall:gap-5">
          {/* Header Kartu */}
          <header className="flex flex-col gap-1 text-center sm:text-left">
            <h1 className="text-[22px] sm:text-2xl font-bold leading-tight tracking-tight text-charcoal-purple">
              Selamat Datang Kembali
            </h1>
            <p className="text-[13px] sm:text-sm text-slate-purple leading-snug">
              {isSupervisor
                ? 'Masuk sebagai supervisor untuk mengelola shift dan otorisasi toko.'
                : 'Masuk untuk memulai sesi kasir Anda.'}
            </p>
          </header>

          {/* Segmented Tab Toggle */}
          <div
            role="tablist"
            aria-label="Mode masuk PIN"
            className="flex items-center gap-1 p-1 rounded-xl bg-lavender-mist border border-subtle-divider"
          >
            <button
              role="tab"
              type="button"
              aria-selected={!isSupervisor}
              onClick={() => handleTabChange('cashier')}
              className={`flex-1 py-2 tall:py-2.5 px-3 rounded-lg text-sm font-semibold transition-all duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst ${
                !isSupervisor
                  ? 'bg-primary-soft text-royal-amethyst'
                  : 'text-slate-purple hover:text-charcoal-purple'
              }`}
            >
              PIN Kasir
            </button>

            <button
              role="tab"
              type="button"
              aria-selected={isSupervisor}
              onClick={() => handleTabChange('supervisor')}
              className={`flex-[1.2] py-2 tall:py-2.5 px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst ${
                isSupervisor
                  ? 'bg-primary-soft border border-champagne-gold text-royal-amethyst'
                  : 'text-slate-purple hover:text-charcoal-purple border border-transparent'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>PIN Supervisor</span>
            </button>
          </div>

          {/* Dropdown Pengguna */}
          <UserSelectDropdown
            role={role}
            users={users}
            selectedUser={selectedUser}
            onSelect={handleSelectUser}
            onOpenChange={setIsDropdownOpen}
            disabled={isSubmitting}
          />

          {/* Indikator 6 Digit PIN */}
          <PinDots
            length={pin.length}
            role={role}
            isError={isErrorDots}
            isShaking={isShaking}
            errorMessage={errorMessage}
            lockRemainingSec={lockRemainingSec}
          />

          {/* Keypad Numerik 3x4 */}
          <PinKeypad
            onDigit={handleAppendDigit}
            onBackspace={handleBackspace}
            onClear={handleClear}
            disabled={isSubmitting || isLocked}
          />

          {/* Tombol Aksi Utama */}
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 tall:py-3.5 rounded-xl bg-royal-amethyst hover:bg-royal-amethyst-hover active:scale-[0.99] text-white text-[15px] font-semibold transition-all duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-royal-amethyst disabled:active:scale-100"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              <span>
                {isSupervisor ? 'Masuk sebagai Supervisor' : 'Masuk ke Kasir'}
              </span>
            )}
          </button>

          {/* Bantuan Lupa PIN */}
          <footer className="text-center pt-0.5">
            <button
              type="button"
              onClick={handleForgotPin}
              className="text-[13px] sm:text-sm text-slate-purple hover:text-royal-amethyst transition-colors duration-100 focus-visible:outline-none focus-visible:underline"
            >
              Lupa PIN? Hubungi Supervisor
            </button>
          </footer>
        </article>

        <LoginInstallCard />
      </section>
    </main>
  );
}
