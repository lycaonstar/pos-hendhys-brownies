import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HeaderInstallButton } from '../pwa/InstallAppBanner';
import { LogoutShiftModal } from '../shift/LogoutShiftModal';

interface SupervisorShellProps {
  hideHeader?: boolean;
  lockViewport?: boolean;
  title?: string;
  subtitle?: string;
  children?: ReactNode;
}

function getTodayLabelId(): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
}

export function SupervisorShell({
  hideHeader = false,
  lockViewport = false,
  title,
  subtitle,
  children,
}: SupervisorShellProps) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const todayLabel = useMemo(() => getTodayLabelId(), []);
  const isDashboard = location.pathname === '/dashboard';

  if (!user) return null;

  const avatarElement = user.avatarUrl ? (
    <img
      src={user.avatarUrl}
      alt={user.displayLabel}
      className="w-8 h-8 rounded-full object-cover border border-[#E5C158]/70 shrink-0"
    />
  ) : (
    <span className="w-8 h-8 rounded-full bg-[#F3E8FF] text-[#6D28D9] border border-[#E5C158]/70 flex items-center justify-center text-xs font-bold shrink-0">
      {user.initials}
    </span>
  );

  return (
    <div
      className={`bg-[#F8F7FC] text-[#1F1633] font-sans flex flex-col ${
        lockViewport ? 'min-h-dvh lg:h-dvh lg:overflow-hidden' : 'min-h-dvh'
      }`}
    >
      {/* Top Navbar Sticky khusus Supervisor */}
      <header className="sticky top-0 z-30 shrink-0 bg-[#2E1065] text-white border-b border-[#E5C158]/30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Kiri: Tombol Kembali (kecuali /dashboard) & Brand */}
          <div className="flex items-center gap-3 min-w-0">
            {!isDashboard && (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                title="Kembali ke Dashboard"
                aria-label="Kembali ke Dashboard"
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            <Link
              to="/dashboard"
              className="flex items-center gap-2.5 min-w-0 group focus:outline-none"
            >
              <div className="w-9 h-9 rounded-full overflow-hidden border border-[#E5C158]/60 bg-[#1A093A] shrink-0">
                <img
                  src="/assets/logo-hendhys.jpg"
                  alt="Hendhy's Brownies"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-sm font-bold text-white truncate group-hover:text-[#F3E8FF] transition-colors">
                  Hendhy&apos;s Brownies
                </p>
                <p className="text-[11px] font-semibold text-[#E5C158] truncate">
                  Portal Supervisor
                </p>
              </div>
            </Link>
          </div>

          {/* Kanan: Tanggal, Pasang App, Badge Supervisor, Profil, Keluar */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <span className="hidden md:inline-block text-xs font-medium text-[#E9E4F5]/80 tabular-nums whitespace-nowrap">
              {todayLabel}
            </span>

            <HeaderInstallButton variant="topbar" />

            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E5C158] text-[#1A093A] text-[10.5px] font-bold leading-none whitespace-nowrap">
              Supervisor
            </span>

            <div className="flex items-center gap-2 min-w-0" title={user.displayLabel}>
              {avatarElement}
              <span className="hidden sm:inline-block text-xs font-semibold text-white max-w-[120px] truncate">
                {user.displayLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(true)}
              aria-label="Keluar dari sesi Supervisor"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Area Konten */}
      <main
        className={`flex-1 bg-[#F8F7FC] ${
          lockViewport
            ? 'min-h-0 flex flex-col overflow-hidden'
            : 'min-h-[calc(100dvh-4rem)]'
        }`}
      >
        <div
          className={`max-w-7xl mx-auto w-full px-4 sm:px-6 ${
            lockViewport
              ? 'py-4 sm:py-5 lg:py-4 flex-1 min-h-0 flex flex-col'
              : 'py-6 sm:py-8'
          }`}
        >
          {!hideHeader && title && (
            <div className="mb-6 space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold text-[#1F1633] tracking-tight">
                {title}
              </h1>
              {subtitle && <p className="text-xs sm:text-sm text-[#6B6080]">{subtitle}</p>}
            </div>
          )}
          {children ?? <Outlet />}
        </div>
      </main>

      <LogoutShiftModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
      />
    </div>
  );
}
