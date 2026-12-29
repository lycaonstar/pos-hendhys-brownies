import { useEffect } from 'react';
import {
  Download,
  Loader2,
  Monitor,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePwa } from '../../context/PwaContext';

export function LoginInstallCard() {
  const { isStandalone, isInstalling, triggerInstall } = usePwa();

  if (isStandalone) {
    return null;
  }

  return (
    <div className="w-full max-w-[420px] bg-crisp-white rounded-2xl p-3.5 sm:px-4 sm:py-3.5 border border-subtle-divider shadow-velvet-card flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-primary-soft border border-primary-tonal-border text-royal-amethyst flex items-center justify-center shrink-0">
          <Download className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-charcoal-purple leading-tight">
            Pasang Aplikasi POS di Perangkat Ini
          </p>
          <p className="text-[11.5px] text-slate-purple leading-snug mt-0.5">
            Jalankan layar penuh di Laptop/PC Kasir atau HP tanpa buka tab browser.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void triggerInstall()}
        disabled={isInstalling}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-royal-amethyst hover:bg-royal-amethyst-hover active:scale-[0.98] text-white text-xs font-semibold transition-all duration-100 whitespace-nowrap disabled:opacity-60"
      >
        {isInstalling ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>Download / Pasang</span>
      </button>
    </div>
  );
}

interface HeaderInstallButtonProps {
  variant?: 'topbar' | 'sidebar' | 'drawer';
}

export function HeaderInstallButton({ variant = 'topbar' }: HeaderInstallButtonProps) {
  const { isStandalone, isInstalling, triggerInstall } = usePwa();

  if (isStandalone) {
    return null;
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={() => void triggerInstall()}
        disabled={isInstalling}
        title="Pasang Aplikasi POS"
        aria-label="Pasang Aplikasi POS"
        className="w-16 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-champagne-gold hover:bg-white/10 transition-colors duration-100 disabled:opacity-60"
      >
        {isInstalling ? (
          <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
        ) : (
          <Download className="w-[18px] h-[18px] shrink-0" />
        )}
        <span className="text-[10px] leading-tight text-center font-semibold">Pasang</span>
      </button>
    );
  }

  if (variant === 'drawer') {
    return (
      <button
        type="button"
        onClick={() => void triggerInstall()}
        disabled={isInstalling}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-champagne-gold/20 hover:bg-champagne-gold/30 border border-champagne-gold/45 text-champagne-gold text-sm font-semibold transition-colors disabled:opacity-60"
      >
        {isInstalling ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span>Pasang Aplikasi POS</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void triggerInstall()}
      disabled={isInstalling}
      title="Pasang Aplikasi POS di perangkat ini"
      aria-label="Pasang Aplikasi POS"
      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-champagne-gold/20 hover:bg-champagne-gold/30 border border-champagne-gold/50 text-champagne-gold text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
    >
      {isInstalling ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
      ) : (
        <Download className="w-3.5 h-3.5 shrink-0" />
      )}
      <span className="hidden sm:inline">Pasang App</span>
    </button>
  );
}

export function InstallGuideModal() {
  const { isInstallGuideOpen, closeInstallGuide, isStandalone } = usePwa();

  useEffect(() => {
    if (!isInstallGuideOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeInstallGuide();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInstallGuideOpen, closeInstallGuide]);

  if (!isInstallGuideOpen || isStandalone) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={closeInstallGuide}
        className="fixed inset-0 bg-velvet-night/60 backdrop-blur-[2px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
        className="relative z-10 w-full max-w-md bg-crisp-white rounded-2xl border border-subtle-divider shadow-velvet-dropdown overflow-hidden animate-toast-in"
      >
        <div className="bg-gradient-to-br from-deep-velvet-purple to-velvet-night text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-champagne-gold/15 border border-champagne-gold/40 flex items-center justify-center shrink-0 text-champagne-gold">
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="install-guide-title" className="text-base font-bold leading-tight">
                Cara Pasang Aplikasi POS
              </h2>
              <p className="text-xs text-dark-muted mt-0.5">
                Ikuti 1 langkah singkat sesuai perangkat Anda
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeInstallGuide}
            aria-label="Tutup panduan instalasi"
            className="p-1.5 rounded-lg text-dark-muted hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-3">
          <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary-soft text-royal-amethyst flex items-center justify-center shrink-0">
              <Monitor className="w-4 h-4" />
            </div>
            <div className="text-xs leading-relaxed text-charcoal-purple">
              <p className="font-bold">Laptop / PC Windows (Chrome &amp; Microsoft Edge)</p>
              <p className="text-slate-purple mt-0.5">
                Klik ikon <strong>Install Aplikasi</strong> (monitor dengan panah unduh) di
                ujung kanan kolom alamat URL atas, lalu klik <strong>Instal</strong>.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary-soft text-royal-amethyst flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="text-xs leading-relaxed text-charcoal-purple">
              <p className="font-bold">HP / Tablet Android (Chrome)</p>
              <p className="text-slate-purple mt-0.5">
                Ketuk menu <strong>⋮ (titik tiga)</strong> di kanan atas, lalu pilih{' '}
                <strong>Tambahkan ke layar utama / Instal aplikasi</strong>.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary-soft text-royal-amethyst flex items-center justify-center shrink-0">
              <Share className="w-4 h-4" />
            </div>
            <div className="text-xs leading-relaxed text-charcoal-purple">
              <p className="font-bold">iPhone / iPad (Safari)</p>
              <p className="text-slate-purple mt-0.5">
                Ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah layar, lalu
                pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeInstallGuide}
            className="mt-1 w-full py-2.5 rounded-xl bg-royal-amethyst hover:bg-royal-amethyst-hover text-white text-sm font-semibold transition-colors"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
