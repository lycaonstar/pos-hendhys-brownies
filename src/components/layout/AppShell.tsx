import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  Calculator,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  Tag,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useShift } from '../../context/ShiftContext';
import { formatRupiah } from '../../utils/currencyUtils';
import { HeaderInstallButton } from '../pwa/InstallAppBanner';
import { LogoutShiftModal } from '../shift/LogoutShiftModal';
import { SupervisorShell } from './SupervisorShell';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  supervisorOnly: boolean;
}

const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { to: '/kasir', label: 'Kasir', icon: Calculator, supervisorOnly: false },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, supervisorOnly: true },
  { to: '/produk-kasir', label: 'Produk', icon: Package, supervisorOnly: false },
  { to: '/pesanan', label: 'Pesanan', icon: ReceiptText, supervisorOnly: false },
  { to: '/produk', label: 'Produk', icon: Package, supervisorOnly: true },
  { to: '/stok', label: 'Stok', icon: Boxes, supervisorOnly: false },
  { to: '/label', label: 'Label', icon: Tag, supervisorOnly: false },
  { to: '/laporan', label: 'Laporan', icon: BarChart3, supervisorOnly: true },
];

const SETTINGS_NAV_ITEM: NavItem = {
  to: '/pengaturan',
  label: 'Pengaturan',
  icon: Settings,
  supervisorOnly: true,
};

interface AppShellProps {
  hideHeader?: boolean;
  lockViewport?: boolean;
  title?: string;
  subtitle?: string;
  children?: ReactNode;
}

export default function AppShell({
  hideHeader = false,
  lockViewport = false,
  title,
  subtitle,
  children,
}: AppShellProps) {
  const { user } = useAuth();
  const { activeShift } = useShift();
  const location = useLocation();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const isSupervisor = user?.role === 'supervisor';

  const visibleNavItems = useMemo(
    () => PRIMARY_NAV_ITEMS.filter((item) => (item.supervisorOnly ? isSupervisor : true)),
    [isSupervisor],
  );

  useEffect(() => {
    setIsMobileDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen]);

  const isRouteActive = (targetPath: string) => {
    if (targetPath === '/kasir' && location.pathname === '/buka-shift') {
      return true;
    }
    return location.pathname === targetPath;
  };

  if (!user) return null;

  if (user.role === 'supervisor') {
    return (
      <SupervisorShell
        hideHeader={hideHeader}
        lockViewport={lockViewport}
        title={title}
        subtitle={subtitle}
      >
        {children}
      </SupervisorShell>
    );
  }

  const avatarElement = user.avatarUrl ? (
    <img
      src={user.avatarUrl}
      alt={user.displayLabel}
      className="w-9 h-9 rounded-full object-cover border border-champagne-gold/65 shrink-0"
    />
  ) : (
    <span className="w-9 h-9 rounded-full bg-primary-soft text-royal-amethyst border border-champagne-gold/65 flex items-center justify-center text-xs font-bold shrink-0">
      {user.initials}
    </span>
  );

  return (
    <div
      className={`min-h-dvh flex flex-col md:flex-row bg-lavender-mist ${
        hideHeader || lockViewport ? 'lg:h-dvh lg:overflow-hidden' : ''
      }`}
    >
      {/* Sidebar Desktop/Tablet (80px) */}
      <aside
        aria-label="Navigasi utama"
        className="hidden md:flex md:flex-col md:items-center md:w-20 md:shrink-0 md:sticky md:top-0 md:h-dvh bg-deep-velvet-purple text-white py-3.5 select-none z-20"
      >
        {/* Logo HD */}
        <div className="w-14 h-14 rounded-2xl overflow-hidden border border-champagne-gold/60 bg-velvet-night shadow-[0_6px_18px_-6px_rgba(216,179,106,0.45)] shrink-0 mb-3">
          <img
            src="/assets/logo-hendhys.jpg"
            alt="Hendhy's Brownies"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Menu Utama */}
        <nav className="flex-1 w-full px-1.5 flex flex-col items-center gap-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`w-16 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all duration-150 ${
                  active
                    ? 'bg-royal-amethyst text-white font-semibold ring-1 ring-champagne-gold/45 shadow-[0_8px_18px_-6px_rgba(109,40,217,0.75)]'
                    : 'text-dark-muted hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="text-[10.5px] leading-tight text-center">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Bagian Bawah: Pasang App, Pengaturan (Supervisor), Profil, Logout */}
        <div className="mt-auto pt-2 w-full px-1.5 flex flex-col items-center gap-2 shrink-0">
          <HeaderInstallButton variant="sidebar" />

          {isSupervisor && (
            <NavLink
              to={SETTINGS_NAV_ITEM.to}
              className={`w-16 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors duration-100 ${
                isRouteActive(SETTINGS_NAV_ITEM.to)
                  ? 'bg-royal-amethyst text-white font-semibold shadow-sm'
                  : 'text-dark-muted hover:bg-white/10 hover:text-white font-medium'
              }`}
            >
              <Settings className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[10px] leading-tight text-center">
                {SETTINGS_NAV_ITEM.label}
              </span>
            </NavLink>
          )}

          <div className="w-10 h-px bg-white/10" aria-hidden="true" />

          <div className="flex flex-col items-center gap-1.5" title={user.displayLabel}>
            {avatarElement}
            {isSupervisor ? (
              <span className="px-1.5 py-0.5 rounded-full bg-champagne-gold text-velvet-night text-[9.5px] font-bold leading-none">
                Supervisor
              </span>
            ) : (
              <span className="text-[10.5px] font-medium text-dark-muted leading-none">
                Kasir
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsLogoutModalOpen(true)}
            aria-label={activeShift ? 'Tutup shift atau keluar' : 'Keluar'}
            title={activeShift ? 'Tutup Shift / Kunci Layar' : 'Keluar'}
            className="w-10 h-9 rounded-xl text-dark-muted hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors duration-100"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </aside>

      {/* Top Bar Mobile (< 768px) */}
      {!hideHeader && (
        <header className="md:hidden h-14 bg-deep-velvet-purple text-white px-3.5 flex items-center justify-between gap-2 sticky top-0 z-20 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            aria-label="Buka menu navigasi"
            className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <img
            src="/assets/logo-hendhys.jpg"
            alt="Hendhy's Brownies"
            className="w-9 h-9 rounded-xl object-cover border border-champagne-gold/60 shrink-0"
          />
          <span className="text-sm font-bold truncate">Hendhy&apos;s Brownies</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSupervisor ? (
            <span className="px-2 py-0.5 rounded-full bg-champagne-gold text-velvet-night text-[10px] font-bold">
              Supervisor
            </span>
          ) : (
            <span className="text-xs font-medium text-dark-muted">Kasir</span>
          )}
          <button
            type="button"
            onClick={() => setIsLogoutModalOpen(true)}
            aria-label="Keluar atau tutup shift"
            className="w-9 h-9 rounded-xl hover:bg-white/10 text-dark-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>
      )}

      {/* Drawer Navigasi Mobile */}
      {isMobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-30 flex">
          <div
            aria-hidden="true"
            onClick={() => setIsMobileDrawerOpen(false)}
            className="fixed inset-0 bg-[#1F1633]/50 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi mobile"
            className="relative z-10 w-64 max-w-[82vw] bg-deep-velvet-purple text-white h-full p-4 flex flex-col justify-between shadow-xl"
          >
            <div className="flex flex-col gap-4 overflow-y-auto">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/assets/logo-hendhys.jpg"
                    alt="Hendhy's Brownies"
                    className="w-10 h-10 rounded-xl object-cover border border-champagne-gold/60 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">Hendhy&apos;s Brownies</p>
                    <p className="text-[11px] text-dark-muted truncate">POS &amp; Manajemen</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  aria-label="Tutup menu"
                  className="p-1.5 rounded-lg text-dark-muted hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex flex-col gap-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.to);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                        active
                          ? 'bg-royal-amethyst text-white font-semibold'
                          : 'text-dark-muted hover:bg-white/10 hover:text-white font-medium'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
                {isSupervisor && (
                  <NavLink
                    to={SETTINGS_NAV_ITEM.to}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                      isRouteActive(SETTINGS_NAV_ITEM.to)
                        ? 'bg-royal-amethyst text-white font-semibold'
                        : 'text-dark-muted hover:bg-white/10 hover:text-white font-medium'
                    }`}
                  >
                    <Settings className="w-[18px] h-[18px] shrink-0" />
                    <span>{SETTINGS_NAV_ITEM.label}</span>
                  </NavLink>
                )}
              </nav>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-col gap-3">
              {activeShift && (
                <div className="px-3 py-2 rounded-xl bg-velvet-night/70 border border-champagne-gold/30 text-xs">
                  <p className="font-semibold text-champagne-gold">{activeShift.shiftName} Aktif</p>
                  <p className="text-dark-muted tabular-nums">
                    Modal: {formatRupiah(activeShift.openingCash)}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                {avatarElement}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{user.displayLabel}</p>
                  {isSupervisor ? (
                    <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded-full bg-champagne-gold text-velvet-night text-[10px] font-bold leading-none">
                      Supervisor
                    </span>
                  ) : (
                    <p className="text-xs text-dark-muted">Kasir</p>
                  )}
                </div>
              </div>

              <HeaderInstallButton variant="drawer" />

              <button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  setIsLogoutModalOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{activeShift ? 'Tutup Shift / Keluar' : 'Keluar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Area Konten Utama */}
      <div
        className={`flex-1 min-w-0 bg-lavender-mist flex flex-col ${
          hideHeader || lockViewport
            ? 'min-h-dvh lg:h-dvh lg:overflow-hidden'
            : 'min-h-[calc(100dvh-3.5rem)] md:min-h-dvh'
        }`}
      >
        <Outlet />
      </div>

      <LogoutShiftModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
      />
    </div>
  );
}
