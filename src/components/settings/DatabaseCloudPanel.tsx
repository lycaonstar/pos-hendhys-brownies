import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useCloudSync } from '../../context/CloudSyncContext';
import { useToast } from '../../context/ToastContext';
import {
  archiveAndPurgeOldOrders,
  downloadFullBackupJson,
  exportOrdersToExcelCsv,
  formatStorageBytes,
  getStorageHealthReport,
  restoreFromBackupJson,
} from '../../utils/archiveService';
import { formatRupiah } from '../../utils/currencyUtils';

const KEEP_PERIOD_OPTIONS = [
  { value: 90, label: 'Simpan 3 Bulan Terakhir (90 Hari)' },
  { value: 180, label: 'Simpan 6 Bulan Terakhir (180 Hari)' },
  { value: 365, label: 'Simpan 1 Tahun Terakhir (365 Hari)' },
  { value: 0, label: 'Arsipkan Semua Transaksi Sebelum Hari Ini' },
] as const;

function formatLastSynced(iso: string | null): string {
  if (!iso) return 'Belum pernah tersinkronisasi';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(parsed);
}

export function DatabaseCloudPanel() {
  const { cloudConnected, syncStatus, lastSyncedAt, remoteDbBytes, syncNow } = useCloudSync();
  const { showToast } = useToast();

  const [refreshTick, setRefreshTick] = useState(0);
  const [keepDays, setKeepDays] = useState<number>(180);
  const [isSyncingManual, setIsSyncingManual] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    content: string;
  } | null>(null);

  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const report = useMemo(() => {
    void refreshTick;
    return getStorageHealthReport(remoteDbBytes);
  }, [remoteDbBytes, refreshTick]);

  useEffect(() => {
    const handleStorage = () => {
      setRefreshTick((prev) => prev + 1);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleManualSync = async () => {
    setIsSyncingManual(true);
    try {
      await syncNow();
      setRefreshTick((prev) => prev + 1);
      showToast(
        cloudConnected
          ? 'Sinkronisasi PostgreSQL selesai.'
          : 'Status koneksi diperiksa (saat ini masih mode lokal).',
        cloudConnected ? 'success' : 'info',
        3000,
      );
    } finally {
      setIsSyncingManual(false);
    }
  };

  const handleRunArchive = () => {
    setIsArchiving(true);
    try {
      const result = archiveAndPurgeOldOrders(keepDays);
      setConfirmArchive(false);
      setRefreshTick((prev) => prev + 1);

      if (result.archivedCount === 0) {
        showToast(
          'Belum ada transaksi lama yang melewati batas periode arsip.',
          'info',
          3500,
        );
        return;
      }

      showToast(
        `${result.archivedCount} transaksi diarsipkan (${formatStorageBytes(result.freedBytes)} ruang dilegakan). File backup JSON & CSV sudah diunduh otomatis.`,
        'success',
        5500,
      );
    } catch {
      showToast('Gagal mengarsipkan transaksi lama.', 'error');
    } finally {
      setIsArchiving(false);
    }
  };

  const handleBackupJson = () => {
    try {
      const result = downloadFullBackupJson();
      showToast(
        `Backup lengkap berhasil diunduh (${result.filename}, ${result.keyCount} koleksi).`,
        'success',
        3500,
      );
    } catch {
      showToast('Gagal membuat file backup JSON.', 'error');
    }
  };

  const handleExportCsv = () => {
    try {
      const result = exportOrdersToExcelCsv();
      showToast(
        `Ekspor Excel CSV berhasil (${result.rowCount} transaksi ke ${result.filename}).`,
        'success',
        3500,
      );
    } catch {
      showToast('Gagal mengekspor transaksi ke CSV.', 'error');
    }
  };

  const handleRestoreFileSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingRestore({ filename: file.name, content: reader.result });
      }
    };
    reader.onerror = () => {
      showToast('Gagal membaca file backup JSON.', 'error');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    try {
      const result = restoreFromBackupJson(pendingRestore.content);
      setPendingRestore(null);
      setRefreshTick((prev) => prev + 1);
      showToast(
        `Data berhasil dipulihkan (${result.restoredKeys} koleksi). Memuat ulang data...`,
        'success',
        3500,
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 900);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'File backup tidak valid.';
      showToast(message, 'error', 4500);
      setPendingRestore(null);
    }
  };

  const barPercent = Math.max(report.usagePercent > 0 ? 1.5 : 0, Math.min(100, report.usagePercent));
  const barColorClass =
    report.usagePercent >= 85
      ? 'bg-[#BA1A1A]'
      : report.usagePercent >= 65
        ? 'bg-[#D97706]'
        : 'bg-[#6D28D9]';

  const statusBadgeText = cloudConnected
    ? syncStatus === 'syncing'
      ? 'Menyinkronkan...'
      : syncStatus === 'offline'
        ? 'Offline — Antre Sinkron'
        : 'Terhubung — PostgreSQL 24 Jam'
    : 'Mode Lokal — Siap Disambung ke Cloud';

  return (
    <div className="lg:col-span-9 space-y-5">
      {/* Kartu 1: Status Cloud PostgreSQL 24/7 */}
      <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                cloudConnected
                  ? 'bg-[#D1FAE5] text-[#065F46]'
                  : 'bg-[#F3E8FF] text-[#6D28D9]'
              }`}
            >
              {cloudConnected ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <CloudOff className="w-5 h-5" />
              )}
            </span>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-bold text-[#1F1633]">
                  Status Cloud PostgreSQL 24/7
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    cloudConnected
                      ? 'bg-[#D1FAE5] text-[#065F46]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      cloudConnected ? 'bg-[#059669]' : 'bg-[#D97706]'
                    }`}
                  />
                  {statusBadgeText}
                </span>
              </div>
              <p className="text-xs text-[#6B6080] leading-relaxed">
                {cloudConnected
                  ? 'Seluruh transaksi, stok FEFO, bahan baku, shift, dan otorisasi Supervisor tersinkronisasi otomatis antar HP & PC POS.'
                  : 'Saat ini berjalan cepat di penyimpanan lokal perangkat. Setelah Repo GitHub, Cloudflare Pages, dan Supabase dihubungkan, data otomatis tersinkronisasi 24 jam tanpa biaya.'}
              </p>
              <p className="text-[11px] font-medium text-[#6B6080] tabular-nums">
                Sinkronisasi terakhir: {formatLastSynced(lastSyncedAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={isSyncingManual}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {isSyncingManual ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 shrink-0" />
            )}
            <span>Sinkronkan Sekarang</span>
          </button>
        </div>
      </section>

      {/* Kartu 2: Kapasitas Database & Anti-Penuh */}
      <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <HardDrive className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">
              Kapasitas Database &amp; Anti-Penuh (Kuota Free 500 MB)
            </h2>
            <p className="text-xs text-[#6B6080]">
              Pemakaian ruang database dipantau otomatis agar tetap lega selamanya tanpa biaya upgrade.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs gap-2 tabular-nums">
            <span className="font-semibold text-[#1F1633]">
              Terpakai: {formatStorageBytes(report.effectiveBytes)} dari 500 MB
            </span>
            <span className="font-bold text-[#6D28D9]">
              {report.usagePercent.toFixed(2)}%
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-[#F3E8FF] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
              style={{ width: `${barPercent}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] p-3.5">
            <p className="text-[11px] font-semibold text-[#6B6080]">Transaksi Aktif</p>
            <p className="mt-1 text-lg font-bold text-[#1F1633] tabular-nums">
              {report.activeOrdersCount.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-[#6B6080]">Rincian struk tersimpan</p>
          </div>

          <div className="rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] p-3.5">
            <p className="text-[11px] font-semibold text-[#6B6080]">Rekap Permanen</p>
            <p className="mt-1 text-lg font-bold text-[#1F1633] tabular-nums">
              {report.archivedDaysCount.toLocaleString('id-ID')} hari
            </p>
            <p className="text-[11px] text-[#6B6080] tabular-nums">
              {report.archivedPaidOrdersCount.toLocaleString('id-ID')} struk diarsipkan
            </p>
          </div>

          <div className="rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] p-3.5">
            <p className="text-[11px] font-semibold text-[#6B6080]">Omzet Terarsip</p>
            <p className="mt-1 text-base font-bold text-[#2E1065] tabular-nums truncate">
              {formatRupiah(report.archivedNetSales)}
            </p>
            <p className="text-[11px] text-[#6B6080]">Aman tersimpan permanen</p>
          </div>

          <div className="rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] p-3.5">
            <p className="text-[11px] font-semibold text-[#6B6080]">Sisa Kapasitas</p>
            <p className="mt-1 text-lg font-bold text-[#065F46] tabular-nums">
              ±{report.estimatedRemainingOrders.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-[#6B6080]">Estimasi struk lagi</p>
          </div>
        </div>

        {report.needsArchiveWarning ? (
          <div className="flex items-start gap-2.5 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] px-3.5 py-3 text-xs text-[#92400E]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Ruang database mulai padat. Jalankan <strong>Arsipkan &amp; Legakan Database</strong> di bawah agar omzet harian tetap utuh dan kapasitas kembali lega.
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-[#D1FAE5]/60 border border-[#A7F3D0] px-3.5 py-2.5 text-xs text-[#065F46]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Kapasitas database sangat lega dan aman untuk operasional jangka panjang.</span>
          </div>
        )}
      </section>

      {/* Kartu 3: Auto-Archive & Pembersih Ruang Database */}
      <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Archive className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">
              Auto-Archive &amp; Pembersih Ruang Database
            </h2>
            <p className="text-xs text-[#6B6080]">
              Transaksi lama otomatis direkap ke ringkasan harian permanen, diunduh sebagai file arsip JSON &amp; CSV, lalu ruang aktif dilegakan.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="archive-period-select"
              className="block text-xs font-semibold text-[#1F1633]"
            >
              Periode Transaksi yang Tetap Disimpan Aktif
            </label>
            <select
              id="archive-period-select"
              value={keepDays}
              onChange={(e) => {
                setKeepDays(Number(e.target.value));
                setConfirmArchive(false);
              }}
              className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm font-medium text-[#1F1633] focus:border-[#6D28D9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15"
            >
              {KEEP_PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {!confirmArchive ? (
            <button
              type="button"
              onClick={() => setConfirmArchive(true)}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2E1065] hover:bg-[#1A0B2E] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <Archive className="w-4 h-4 shrink-0" />
              <span>Arsipkan &amp; Legakan Database</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRunArchive}
                disabled={isArchiving}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {isArchiving && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>Ya, Arsipkan Sekarang</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmArchive(false)}
                className="px-3.5 py-2.5 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-[#6B6080] text-xs sm:text-sm font-semibold transition-colors"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Kartu 4: Backup & Pulihkan Data */}
      <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Database className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">
              Backup &amp; Pulihkan Data Toko
            </h2>
            <p className="text-xs text-[#6B6080]">
              Simpan cadangan penuh ke Google Drive / PC Anda kapan saja, atau ekspor laporan ke Excel.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={handleBackupJson}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#F3E8FF] hover:bg-[#E9D5FF] border border-[#D3BBFF] text-[#5B21B6] text-xs sm:text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Backup Lengkap (.JSON)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#D1FAE5] hover:bg-[#A7F3D0] border border-[#6EE7B7] text-[#065F46] text-xs sm:text-sm font-semibold transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Ekspor Excel (.CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#F8F7FC] hover:bg-[#F3E8FF] border border-[#E9E4F5] text-[#1F1633] text-xs sm:text-sm font-semibold transition-colors"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Pulihkan Backup (.JSON)</span>
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFileSelected}
            className="hidden"
          />
        </div>

        {pendingRestore && (
          <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-[#9F1239] space-y-0.5">
              <p className="font-bold">Konfirmasi Pemulihan Data</p>
              <p>
                Pulihkan seluruh data dari <strong>{pendingRestore.filename}</strong>? Data saat ini pada koleksi yang sama akan ditimpa.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="px-4 py-2 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] text-white text-xs font-semibold transition-colors"
              >
                Ya, Pulihkan
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-3.5 py-2 rounded-xl border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-[#9F1239] text-xs font-semibold transition-colors"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
