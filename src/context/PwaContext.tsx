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
import { useToast } from './ToastContext';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface VersionManifest {
  version?: string;
  builtAt?: string;
}

interface PwaContextValue {
  isStandalone: boolean;
  isKioskMode: boolean;
  canDirectInstall: boolean;
  isInstalling: boolean;
  triggerInstall: () => Promise<void>;
  quitApp: () => void;
  isInstallGuideOpen: boolean;
  openInstallGuide: () => void;
  closeInstallGuide: () => void;
  isUpdateAvailable: boolean;
  isDismissedUpdate: boolean;
  dismissUpdate: () => void;
  isApplyingUpdate: boolean;
  applyUpdate: () => Promise<void>;
  checkForUpdate: () => Promise<boolean>;
  appVersion: string;
  updateVersion: string | null;
  updateDownloadPercent: number | null;
  isDownloadingUpdate: boolean;
}

const UPDATE_POLL_INTERVAL_MS = 60_000;
const APP_CACHE_PREFIX = 'hendhys-pos-';
const KIOSK_STORAGE_KEY = 'hendhys_pos_kiosk_mode';
const QUIT_TITLE_SIGNAL = '__HENDHYS_POS_QUIT__';
const APP_VERSION =
  typeof __APP_BUILD_VERSION__ === 'string' && __APP_BUILD_VERSION__.length > 0
    ? __APP_BUILD_VERSION__
    : 'dev';

const PwaContext = createContext<PwaContextValue | null>(null);

function detectKioskMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.posDesktop?.isDesktopApp) {
    return true;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('kiosk') === '1') {
      window.sessionStorage.setItem(KIOSK_STORAGE_KEY, '1');
      return true;
    }
    return window.sessionStorage.getItem(KIOSK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatches =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaMatches || iosStandalone;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();

  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandaloneMode());
  const [isKioskMode] = useState<boolean>(() => detectKioskMode());
  const effectiveStandalone = isStandalone || isKioskMode;
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);
  const [isDismissedUpdate, setIsDismissedUpdate] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [desktopUpdateVersion, setDesktopUpdateVersion] = useState<string | null>(null);
  const [desktopDownloadPercent, setDesktopDownloadPercent] = useState<number | null>(null);
  const [isDesktopDownloading, setIsDesktopDownloading] = useState(false);
  const [isDesktopDownloaded, setIsDesktopDownloaded] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const hasReloadedRef = useRef(false);

  const markUpdateAvailable = useCallback(() => {
    setIsUpdateAvailable(true);
    setIsDismissedUpdate(false);
  }, []);

  const checkForUpdate = useCallback(async (): Promise<boolean> => {
    if (window.posDesktop?.checkForUpdates) {
      const res = await window.posDesktop.checkForUpdates();
      return Boolean(res?.ok);
    }

    let foundUpdate = false;

    const reg = registrationRef.current;
    if (reg) {
      try {
        await reg.update();
        if (reg.waiting && navigator.serviceWorker.controller) {
          foundUpdate = true;
          markUpdateAvailable();
        }
      } catch {
        // Abaikan kegagalan jaringan sementara saat offline
      }
    }

    if (APP_VERSION !== 'dev') {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          const data = (await res.json()) as VersionManifest;
          if (data.version && data.version !== 'dev' && data.version !== APP_VERSION) {
            foundUpdate = true;
            markUpdateAvailable();
          }
        }
      } catch {
        // Abaikan jika sedang offline
      }
    }

    return foundUpdate;
  }, [markUpdateAvailable]);

  // Pantau status standalone & event install prompt dari browser
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const handleDisplayModeChange = () => {
      setIsStandalone(detectStandaloneMode());
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setIsInstallGuideOpen(false);
      showToast(
        "Aplikasi POS Hendhy's Brownies berhasil dipasang di perangkat ini!",
        'success',
        4000,
      );
    };

    mediaQuery?.addEventListener('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery?.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [showToast]);

  // Dengarkan status auto-updater native Electron (GitHub Releases)
  useEffect(() => {
    const desktopBridge = window.posDesktop;
    if (!desktopBridge?.onUpdateStatus) return;

    const unsubscribe = desktopBridge.onUpdateStatus((payload) => {
      if (payload.version) {
        setDesktopUpdateVersion(payload.version);
      }

      if (payload.status === 'available') {
        setIsDesktopDownloading(true);
        setIsDesktopDownloaded(false);
        setDesktopDownloadPercent(0);
        markUpdateAvailable();
      } else if (payload.status === 'downloading') {
        setIsDesktopDownloading(true);
        setIsDesktopDownloaded(false);
        setDesktopDownloadPercent(
          typeof payload.percent === 'number' ? payload.percent : 0,
        );
        markUpdateAvailable();
      } else if (payload.status === 'downloaded') {
        setIsDesktopDownloading(false);
        setIsDesktopDownloaded(true);
        setDesktopDownloadPercent(100);
        markUpdateAvailable();
      } else if (payload.status === 'error') {
        setIsDesktopDownloading(false);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [markUpdateAvailable]);

  // Daftarkan Service Worker dan deteksi pembaruan otomatis
  useEffect(() => {
    if (window.posDesktop?.isDesktopApp) {
      return;
    }
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let isUnmounted = false;
    let pollTimer: number | null = null;
    let currentReg: ServiceWorkerRegistration | null = null;
    let trackedInstallingWorker: ServiceWorker | null = null;

    const handleStateChange = () => {
      if (
        !isUnmounted &&
        trackedInstallingWorker?.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        markUpdateAvailable();
      }
    };

    const handleUpdateFound = () => {
      if (!currentReg) return;
      if (trackedInstallingWorker) {
        trackedInstallingWorker.removeEventListener('statechange', handleStateChange);
      }
      const newWorker = currentReg.installing;
      if (!newWorker) return;
      trackedInstallingWorker = newWorker;
      newWorker.addEventListener('statechange', handleStateChange);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };

    const handleOnline = () => {
      void checkForUpdate();
    };

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        if (isUnmounted) return;
        currentReg = reg;
        registrationRef.current = reg;

        if (reg.waiting && navigator.serviceWorker.controller) {
          markUpdateAvailable();
        }

        reg.addEventListener('updatefound', handleUpdateFound);
        void checkForUpdate();
      })
      .catch(() => {
        // Pendaftaran SW gagal pada konteks non-HTTPS selain localhost
      });

    pollTimer = window.setInterval(() => {
      void checkForUpdate();
    }, UPDATE_POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      isUnmounted = true;
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
      }
      if (currentReg) {
        currentReg.removeEventListener('updatefound', handleUpdateFound);
      }
      if (trackedInstallingWorker) {
        trackedInstallingWorker.removeEventListener('statechange', handleStateChange);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkForUpdate, markUpdateAvailable]);

  const triggerInstall = useCallback(async () => {
    if (effectiveStandalone) {
      showToast('Aplikasi sudah terpasang dan berjalan dalam mode aplikasi.', 'info', 3000);
      return;
    }

    if (!deferredPrompt) {
      setIsInstallGuideOpen(true);
      return;
    }

    setIsInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } catch {
      setIsInstallGuideOpen(true);
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt, effectiveStandalone, showToast]);

  const quitApp = useCallback(() => {
    if (window.posDesktop?.quit) {
      void window.posDesktop.quit();
      return;
    }

    const previousTitle = document.title;
    document.title = QUIT_TITLE_SIGNAL;

    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }

    try {
      window.close();
    } catch {
      // Diabaikan jika diblokir browser biasa
    }

    window.setTimeout(() => {
      document.title = previousTitle;
      showToast(
        'Jika dibuka di tab browser biasa, silakan tutup tab secara manual (Ctrl+W).',
        'info',
        3500,
      );
    }, 800);
  }, [showToast]);

  const openInstallGuide = useCallback(() => {
    setIsInstallGuideOpen(true);
  }, []);

  const closeInstallGuide = useCallback(() => {
    setIsInstallGuideOpen(false);
  }, []);

  const dismissUpdate = useCallback(() => {
    setIsDismissedUpdate(true);
  }, []);

  const applyUpdate = useCallback(async () => {
    if (isApplyingUpdate) return;

    if (window.posDesktop?.isDesktopApp) {
      if (!isDesktopDownloaded) {
        showToast('Pembaruan sedang diunduh di latar belakang. Mohon tunggu sebentar.', 'info', 3000);
        return;
      }
      setIsApplyingUpdate(true);
      await window.posDesktop.installUpdate();
      return;
    }

    setIsApplyingUpdate(true);

    const reloadOnce = () => {
      if (hasReloadedRef.current) return;
      hasReloadedRef.current = true;
      window.location.reload();
    };

    const waitingWorker = registrationRef.current?.waiting;
    if (waitingWorker && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(reloadOnce, 1500);
      return;
    }

    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith(APP_CACHE_PREFIX))
            .map((key) => window.caches.delete(key)),
        );
      }
    } catch {
      // Lanjutkan muat ulang meski penghapusan cache gagal
    }

    reloadOnce();
  }, [isApplyingUpdate, isDesktopDownloaded, showToast]);

  const value = useMemo<PwaContextValue>(
    () => ({
      isStandalone: effectiveStandalone,
      isKioskMode,
      canDirectInstall: deferredPrompt !== null && !effectiveStandalone,
      isInstalling,
      triggerInstall,
      quitApp,
      isInstallGuideOpen,
      openInstallGuide,
      closeInstallGuide,
      isUpdateAvailable,
      isDismissedUpdate,
      dismissUpdate,
      isApplyingUpdate,
      applyUpdate,
      checkForUpdate,
      appVersion: APP_VERSION,
      updateVersion: desktopUpdateVersion,
      updateDownloadPercent: desktopDownloadPercent,
      isDownloadingUpdate: isDesktopDownloading,
    }),
    [
      effectiveStandalone,
      isKioskMode,
      deferredPrompt,
      isInstalling,
      triggerInstall,
      quitApp,
      isInstallGuideOpen,
      openInstallGuide,
      closeInstallGuide,
      isUpdateAvailable,
      isDismissedUpdate,
      dismissUpdate,
      isApplyingUpdate,
      applyUpdate,
      checkForUpdate,
      desktopUpdateVersion,
      desktopDownloadPercent,
      isDesktopDownloading,
    ],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error('usePwa harus digunakan di dalam PwaProvider.');
  }
  return ctx;
}
