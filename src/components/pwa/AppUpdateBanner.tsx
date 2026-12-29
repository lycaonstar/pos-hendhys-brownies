import { Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { usePwa } from '../../context/PwaContext';

export function AppUpdateBanner() {
  const {
    isUpdateAvailable,
    isDismissedUpdate,
    dismissUpdate,
    isApplyingUpdate,
    applyUpdate,
    updateVersion,
    updateDownloadPercent,
    isDownloadingUpdate,
  } = usePwa();

  if (!isUpdateAvailable || isDismissedUpdate) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Notifikasi pembaruan aplikasi"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[400px] z-[90] animate-toast-in bg-gradient-to-br from-deep-velvet-purple to-velvet-night text-white border border-champagne-gold/50 rounded-2xl p-4 shadow-velvet-dropdown"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-champagne-gold/15 border border-champagne-gold/40 flex items-center justify-center shrink-0 text-champagne-gold">
          <Sparkles className="w-5 h-5" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-bold text-white leading-snug">
              Pembaruan Sistem Tersedia{updateVersion ? ` (v${updateVersion})` : ''}
            </h2>
            <button
              type="button"
              onClick={dismissUpdate}
              disabled={isApplyingUpdate}
              aria-label="Tutup pemberitahuan sementara"
              className="p-1 -m-1 rounded-lg text-dark-muted hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="mt-1 text-xs text-dark-muted leading-relaxed">
            {isDownloadingUpdate
              ? `Sedang mengunduh pembaruan POS Hendhy's Brownies (${updateDownloadPercent ?? 0}%)...`
              : "Versi terbaru POS Hendhy's Brownies telah siap. Klik perbarui untuk memuat perbaikan terbaru."}
          </p>

          {isDownloadingUpdate && (
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-champagne-gold transition-all duration-200"
                style={{ width: `${Math.max(4, updateDownloadPercent ?? 0)}%` }}
              />
            </div>
          )}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void applyUpdate()}
              disabled={isApplyingUpdate || isDownloadingUpdate}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-champagne-gold hover:bg-[#d9b448] active:scale-[0.98] text-velvet-night text-xs font-bold transition-all duration-100 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isApplyingUpdate || isDownloadingUpdate ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{isDownloadingUpdate ? 'Mengunduh...' : 'Memasang...'}</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Perbarui Sekarang</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={dismissUpdate}
              disabled={isApplyingUpdate}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              Nanti
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
