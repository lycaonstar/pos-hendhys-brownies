import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CloudSyncProvider } from './context/CloudSyncContext';
import { PwaProvider } from './context/PwaContext';
import { SettingsProvider } from './context/SettingsContext';
import { ShiftProvider, useShift } from './context/ShiftContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { PosAssistantWidget } from './components/assistant/PosAssistantWidget';
import { AppUpdateBanner } from './components/pwa/AppUpdateBanner';
import { InstallGuideModal } from './components/pwa/InstallAppBanner';
import type { UserRole } from './types/auth';

const AppShell = lazy(() => import('./components/layout/AppShell'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const OpenShiftPage = lazy(() => import('./pages/OpenShiftPage'));
const CashierPage = lazy(() => import('./pages/CashierPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const StockPage = lazy(() => import('./pages/StockPage'));
const LabelsPage = lazy(() => import('./pages/LabelsPage'));
const CashierProductsPage = lazy(() => import('./pages/CashierProductsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'));

function PageLoader() {
  return (
    <div className="min-h-dvh bg-lavender-mist flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3">
        <span className="w-8 h-8 rounded-full border-2 border-primary-tonal-border border-t-royal-amethyst animate-spin" />
        <span className="text-xs font-medium text-slate-purple">Memuat halaman...</span>
      </div>
    </div>
  );
}

function getHomeRoute(role: UserRole, hasOpenShift: boolean): string {
  if (role === 'supervisor') return '/dashboard';
  return hasOpenShift ? '/kasir' : '/buka-shift';
}

function RootRedirect() {
  const { isAuthenticated, user } = useAuth();
  const { hasOpenShift } = useShift();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getHomeRoute(user.role, hasOpenShift)} replace />;
}

function PublicLoginRoute() {
  const { isAuthenticated, user } = useAuth();
  const { hasOpenShift } = useShift();
  if (isAuthenticated && user) {
    return <Navigate to={getHomeRoute(user.role, hasOpenShift)} replace />;
  }
  return <LoginPage />;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RequireCashierShift({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { hasOpenShift } = useShift();
  if (user?.role === 'supervisor') {
    return <Navigate to="/dashboard" replace />;
  }
  if (user?.role === 'cashier' && !hasOpenShift) {
    return <Navigate to="/buka-shift" replace />;
  }
  return <>{children}</>;
}

function RequireCashierOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'supervisor') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function ForbiddenRedirect() {
  const { user } = useAuth();
  const { hasOpenShift } = useShift();
  const { showToast } = useToast();

  useEffect(() => {
    showToast('Akses ditolak. Halaman ini khusus Supervisor.', 'warning');
  }, [showToast]);

  const target = user ? getHomeRoute(user.role, hasOpenShift) : '/login';
  return <Navigate to={target} replace />;
}

function RequireSupervisor({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'supervisor') {
    return <ForbiddenRedirect />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ToastProvider>
      <PwaProvider>
        <CloudSyncProvider>
          <SettingsProvider>
          <AuthProvider>
            <ShiftProvider>
              <BrowserRouter>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<RootRedirect />} />
                    <Route path="/login" element={<PublicLoginRoute />} />

                    <Route
                      element={
                        <RequireAuth>
                          <AppShell hideHeader lockViewport />
                        </RequireAuth>
                      }
                    >
                      <Route
                        path="/stok"
                        element={
                          <RequireCashierOnly>
                            <StockPage />
                          </RequireCashierOnly>
                        }
                      />
                      <Route path="/label" element={<LabelsPage />} />
                      <Route path="/produk-kasir" element={<CashierProductsPage />} />
                      <Route
                        path="/produk"
                        element={
                          <RequireCashierOnly>
                            <Navigate to="/produk-kasir" replace />
                          </RequireCashierOnly>
                        }
                      />
                    </Route>

                    <Route
                      element={
                        <RequireAuth>
                          <AppShell hideHeader />
                        </RequireAuth>
                      }
                    >
                      <Route
                        path="/kasir"
                        element={
                          <RequireCashierShift>
                            <CashierPage />
                          </RequireCashierShift>
                        }
                      />
                      <Route path="/pesanan" element={<OrdersPage />} />
                      <Route
                        path="/dashboard"
                        element={
                          <RequireSupervisor>
                            <DashboardPage />
                          </RequireSupervisor>
                        }
                      />
                      <Route
                        path="/pengaturan"
                        element={
                          <RequireSupervisor>
                            <SettingsPage />
                          </RequireSupervisor>
                        }
                      />
                    </Route>

                    <Route
                      element={
                        <RequireAuth>
                          <AppShell />
                        </RequireAuth>
                      }
                    >
                      <Route
                        path="/buka-shift"
                        element={
                          <RequireCashierOnly>
                            <OpenShiftPage />
                          </RequireCashierOnly>
                        }
                      />
                      <Route
                        path="/laporan"
                        element={
                          <RequireSupervisor>
                            <PlaceholderPage pageKey="laporan" />
                          </RequireSupervisor>
                        }
                      />
                    </Route>

                    <Route path="*" element={<RootRedirect />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </ShiftProvider>
          </AuthProvider>
        </SettingsProvider>
        </CloudSyncProvider>
        <AppUpdateBanner />
        <InstallGuideModal />
        <PosAssistantWidget />
      </PwaProvider>
    </ToastProvider>
  );
}
