import { useEffect, useState } from 'react';
import { Bell, Lock, ShieldCheck } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { ToggleSwitch } from './ToggleSwitch';

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)));
}

export function NotificationsSecurityPanel() {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [lowStockAlertEnabled, setLowStockAlertEnabled] = useState(
    settings.lowStockAlertEnabled,
  );
  const [expiryAlertEnabled, setExpiryAlertEnabled] = useState(settings.expiryAlertEnabled);
  const [expiryWarningDays, setExpiryWarningDays] = useState(settings.expiryWarningDays);
  const [requireSupervisorPinForVoid, setRequireSupervisorPinForVoid] = useState(
    settings.requireSupervisorPinForVoid,
  );
  const [requireSupervisorPinForDiscount, setRequireSupervisorPinForDiscount] = useState(
    settings.requireSupervisorPinForDiscount,
  );
  const [supervisorAutoLockMinutes, setSupervisorAutoLockMinutes] = useState(
    settings.supervisorAutoLockMinutes,
  );

  useEffect(() => {
    setLowStockAlertEnabled(settings.lowStockAlertEnabled);
    setExpiryAlertEnabled(settings.expiryAlertEnabled);
    setExpiryWarningDays(settings.expiryWarningDays);
    setRequireSupervisorPinForVoid(settings.requireSupervisorPinForVoid);
    setRequireSupervisorPinForDiscount(settings.requireSupervisorPinForDiscount);
    setSupervisorAutoLockMinutes(settings.supervisorAutoLockMinutes);
  }, [
    settings.lowStockAlertEnabled,
    settings.expiryAlertEnabled,
    settings.expiryWarningDays,
    settings.requireSupervisorPinForVoid,
    settings.requireSupervisorPinForDiscount,
    settings.supervisorAutoLockMinutes,
  ]);

  const handleSave = () => {
    updateSettings({
      lowStockAlertEnabled,
      expiryAlertEnabled,
      expiryWarningDays: clampInt(String(expiryWarningDays), 1, 90, 15),
      requireSupervisorPinForVoid,
      requireSupervisorPinForDiscount,
      supervisorAutoLockMinutes: clampInt(String(supervisorAutoLockMinutes), 1, 60, 5),
    });
    showToast('Pengaturan notifikasi & keamanan berhasil disimpan.', 'success');
  };

  return (
    <section className="lg:col-span-9 space-y-5">
      {/* Card Notifikasi Stok & Kedaluwarsa */}
      <div className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
            <Bell className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">
              Notifikasi Stok &amp; Kedaluwarsa
            </h2>
            <p className="text-xs text-[#6B6080]">
              Atur peringatan stok tipis dan produk yang mendekati tanggal kedaluwarsa.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="notif-low-stock" className="min-w-0 cursor-pointer">
              <p className="text-sm font-semibold text-[#1F1633]">
                Peringatan Stok Menipis / Habis
              </p>
              <p className="text-xs text-[#6B6080]">
                Tampilkan notifikasi saat stok produk mencapai atau di bawah batas minimum.
              </p>
            </label>
            <ToggleSwitch
              id="notif-low-stock"
              checked={lowStockAlertEnabled}
              onChange={setLowStockAlertEnabled}
              ariaLabel="Aktifkan peringatan stok menipis"
            />
          </div>

          <div className="pt-4 border-t border-[#E9E4F5] space-y-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="notif-expiry" className="min-w-0 cursor-pointer">
                <p className="text-sm font-semibold text-[#1F1633]">
                  Peringatan Produk Kedaluwarsa
                </p>
                <p className="text-xs text-[#6B6080]">
                  Tampilkan badge dan daftar peringatan untuk batch yang segera expired.
                </p>
              </label>
              <ToggleSwitch
                id="notif-expiry"
                checked={expiryAlertEnabled}
                onChange={setExpiryAlertEnabled}
                ariaLabel="Aktifkan peringatan produk kedaluwarsa"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] px-4 py-3">
              <label
                htmlFor="notif-expiry-days"
                className="text-xs font-semibold text-[#1F1633]"
              >
                Ambang Peringatan Kedaluwarsa (hari sebelum expired)
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  id="notif-expiry-days"
                  type="number"
                  min={1}
                  max={90}
                  value={expiryWarningDays}
                  onChange={(e) =>
                    setExpiryWarningDays(clampInt(e.target.value, 1, 90, 15))
                  }
                  disabled={!expiryAlertEnabled}
                  className="w-20 rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-sm font-bold text-[#1F1633] text-right tabular-nums focus:outline-none focus:border-[#6D28D9] disabled:opacity-45"
                />
                <span className="text-xs font-medium text-[#6B6080]">hari</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card Keamanan & Otorisasi */}
      <div className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">
              Keamanan &amp; Otorisasi Supervisor
            </h2>
            <p className="text-xs text-[#6B6080]">
              Tentukan aksi sensitif yang wajib mendapat persetujuan Supervisor.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="sec-void-pin" className="min-w-0 cursor-pointer">
              <p className="text-sm font-semibold text-[#1F1633]">
                Wajib Persetujuan Supervisor untuk Void Transaksi
              </p>
              <p className="text-xs text-[#6B6080]">
                Kasir tidak dapat melakukan void transaksi lunas tanpa persetujuan Supervisor.
              </p>
            </label>
            <ToggleSwitch
              id="sec-void-pin"
              checked={requireSupervisorPinForVoid}
              onChange={setRequireSupervisorPinForVoid}
              ariaLabel="Wajib persetujuan supervisor untuk void transaksi"
            />
          </div>

          <div className="pt-4 border-t border-[#E9E4F5] flex items-center justify-between gap-4">
            <label htmlFor="sec-discount-pin" className="min-w-0 cursor-pointer">
              <p className="text-sm font-semibold text-[#1F1633]">
                Wajib Persetujuan Supervisor untuk Diskon Manual
              </p>
              <p className="text-xs text-[#6B6080]">
                Diskon manual di layar kasir membutuhkan persetujuan Supervisor terlebih dahulu.
              </p>
            </label>
            <ToggleSwitch
              id="sec-discount-pin"
              checked={requireSupervisorPinForDiscount}
              onChange={setRequireSupervisorPinForDiscount}
              ariaLabel="Wajib persetujuan supervisor untuk diskon manual"
            />
          </div>

          <div className="pt-4 border-t border-[#E9E4F5] flex items-center justify-between gap-3 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Lock className="w-4 h-4 text-[#6D28D9] shrink-0" />
              <label
                htmlFor="sec-autolock-min"
                className="text-xs font-semibold text-[#1F1633]"
              >
                Auto-Lock Sesi Supervisor saat Tidak Aktif
              </label>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                id="sec-autolock-min"
                type="number"
                min={1}
                max={60}
                value={supervisorAutoLockMinutes}
                onChange={(e) =>
                  setSupervisorAutoLockMinutes(clampInt(e.target.value, 1, 60, 5))
                }
                className="w-20 rounded-xl border border-[#E9E4F5] bg-white px-3 py-1.5 text-sm font-bold text-[#1F1633] text-right tabular-nums focus:outline-none focus:border-[#6D28D9]"
              />
              <span className="text-xs font-medium text-[#6B6080]">menit</span>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E9E4F5] flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
          >
            Simpan Notifikasi &amp; Keamanan
          </button>
        </div>
      </div>
    </section>
  );
}
