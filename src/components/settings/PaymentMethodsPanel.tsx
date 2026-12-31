import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Banknote, CreditCard, QrCode, Upload } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import type { PaymentMethodsSettings } from '../../types/settings';
import { ToggleSwitch } from './ToggleSwitch';

const MAX_QRIS_SIZE_BYTES = 1024 * 1024;
const ALLOWED_QRIS_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function PaymentMethodsPanel() {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();
  const qrisInputRef = useRef<HTMLInputElement | null>(null);

  const [methods, setMethods] = useState<PaymentMethodsSettings>(settings.paymentMethods);
  const [qrisImageUrl, setQrisImageUrl] = useState(settings.qrisImageUrl);
  const [qrisFileName, setQrisFileName] = useState(settings.qrisFileName);

  useEffect(() => {
    setMethods(settings.paymentMethods);
    setQrisImageUrl(settings.qrisImageUrl);
    setQrisFileName(settings.qrisFileName);
  }, [settings.paymentMethods, settings.qrisImageUrl, settings.qrisFileName]);

  const activeCount =
    (methods.cash.enabled ? 1 : 0) +
    (methods.qris.enabled ? 1 : 0) +
    (methods.card.enabled ? 1 : 0);

  const handleToggle = (key: keyof PaymentMethodsSettings, nextValue: boolean) => {
    if (!nextValue && activeCount <= 1) {
      showToast('Minimal 1 metode pembayaran harus tetap aktif.', 'warning');
      return;
    }
    setMethods((prev) => ({
      ...prev,
      [key]: { ...prev[key], enabled: nextValue },
    }));
  };

  const handleQrisFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_QRIS_TYPES.has(file.type)) {
      showToast('Format gambar QRIS harus PNG, JPG, atau WEBP.', 'warning');
      return;
    }
    if (file.size > MAX_QRIS_SIZE_BYTES) {
      showToast('Ukuran gambar QRIS maksimal 1 MB.', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setQrisImageUrl(reader.result);
        setQrisFileName(file.name);
      }
    };
    reader.onerror = () => {
      showToast('Gagal membaca file gambar QRIS.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    updateSettings({
      paymentMethods: {
        cash: {
          ...methods.cash,
          label: methods.cash.label.trim() || 'Tunai',
          note: methods.cash.note.trim(),
        },
        qris: {
          ...methods.qris,
          label: methods.qris.label.trim() || 'QRIS',
          merchantName: methods.qris.merchantName.trim(),
          note: methods.qris.note.trim(),
        },
        card: {
          ...methods.card,
          label: methods.card.label.trim() || 'Kartu / EDC',
          bankInfo: methods.card.bankInfo.trim(),
          note: methods.card.note.trim(),
        },
      },
      qrisImageUrl,
      qrisFileName,
    });
    showToast('Pengaturan metode pembayaran berhasil disimpan.', 'success');
  };

  return (
    <section className="lg:col-span-9 space-y-5">
      <div className="bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
              <CreditCard className="w-[18px] h-[18px]" />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-[#1F1633]">Metode Pembayaran</h2>
              <p className="text-xs text-[#6B6080]">
                Pilih metode yang tersedia di layar pembayaran kasir dan informasi pendukungnya.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-xs font-bold tabular-nums">
            {activeCount} / 3 Aktif
          </span>
        </div>

        <div className="space-y-4">
          {/* Tunai */}
          <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-white border border-[#E9E4F5] text-[#059669] flex items-center justify-center shrink-0">
                  <Banknote className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1F1633]">Tunai (Cash)</p>
                  <p className="text-xs text-[#6B6080]">
                    Pembayaran uang tunai dengan hitung kembalian otomatis.
                  </p>
                </div>
              </div>
              <ToggleSwitch
                id="pm-cash-enabled"
                checked={methods.cash.enabled}
                onChange={(checked) => handleToggle('cash', checked)}
                ariaLabel="Aktifkan metode pembayaran Tunai"
              />
            </div>

            {methods.cash.enabled && (
              <div className="pt-2 border-t border-[#E9E4F5] space-y-1.5">
                <label
                  htmlFor="pm-cash-note"
                  className="block text-xs font-semibold text-[#1F1633]"
                >
                  Catatan Struk / Kasir (opsional)
                </label>
                <input
                  id="pm-cash-note"
                  type="text"
                  value={methods.cash.note}
                  onChange={(e) =>
                    setMethods((prev) => ({
                      ...prev,
                      cash: { ...prev.cash, note: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Mohon periksa kembali uang kembalian."
                  className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
                />
              </div>
            )}
          </div>

          {/* QRIS */}
          <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-white border border-[#E9E4F5] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <QrCode className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1F1633]">QRIS</p>
                  <p className="text-xs text-[#6B6080]">
                    QRIS statis toko untuk e-wallet &amp; mobile banking.
                  </p>
                </div>
              </div>
              <ToggleSwitch
                id="pm-qris-enabled"
                checked={methods.qris.enabled}
                onChange={(checked) => handleToggle('qris', checked)}
                ariaLabel="Aktifkan metode pembayaran QRIS"
              />
            </div>

            {methods.qris.enabled && (
              <div className="pt-3 border-t border-[#E9E4F5] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pm-qris-merchant"
                      className="block text-xs font-semibold text-[#1F1633]"
                    >
                      Nama Merchant QRIS
                    </label>
                    <input
                      id="pm-qris-merchant"
                      type="text"
                      value={methods.qris.merchantName}
                      onChange={(e) =>
                        setMethods((prev) => ({
                          ...prev,
                          qris: { ...prev.qris, merchantName: e.target.value },
                        }))
                      }
                      placeholder="HENDHY'S BROWNIES"
                      className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pm-qris-note"
                      className="block text-xs font-semibold text-[#1F1633]"
                    >
                      Catatan Kasir / Struk
                    </label>
                    <input
                      id="pm-qris-note"
                      type="text"
                      value={methods.qris.note}
                      onChange={(e) =>
                        setMethods((prev) => ({
                          ...prev,
                          qris: { ...prev.qris, note: e.target.value },
                        }))
                      }
                      placeholder="Pastikan dana sudah masuk sebelum konfirmasi."
                      className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
                    />
                  </div>
                </div>

                <input
                  ref={qrisInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrisFileChange}
                  className="hidden"
                />
                <div className="rounded-xl border-2 border-dashed border-[#E9E4F5] bg-white p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {qrisImageUrl ? (
                      <img
                        src={qrisImageUrl}
                        alt="QRIS Statis"
                        className="w-12 h-12 rounded-lg object-contain border border-[#E9E4F5] p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                        <QrCode className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1F1633] truncate">
                        {qrisImageUrl
                          ? qrisFileName || 'Gambar QRIS aktif'
                          : 'Belum ada gambar QRIS'}
                      </p>
                      <p className="text-[11px] text-[#6B6080]">PNG, JPG, WEBP • Maks 1 MB</p>
                      {qrisImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setQrisImageUrl('');
                            setQrisFileName('');
                          }}
                          className="text-[11px] font-semibold text-[#BE123C] hover:underline"
                        >
                          Hapus gambar
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => qrisInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] hover:bg-[#F3E8FF]/60 hover:border-[#6D28D9]/40 text-xs font-semibold text-[#5B21B6] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{qrisImageUrl ? 'Ganti Gambar' : 'Upload QRIS'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Kartu / EDC */}
          <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-white border border-[#E9E4F5] text-[#0EA5E9] flex items-center justify-center shrink-0">
                  <CreditCard className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1F1633]">Kartu / EDC</p>
                  <p className="text-xs text-[#6B6080]">
                    Pembayaran debit/kredit melalui mesin EDC dengan input no. referensi.
                  </p>
                </div>
              </div>
              <ToggleSwitch
                id="pm-card-enabled"
                checked={methods.card.enabled}
                onChange={(checked) => handleToggle('card', checked)}
                ariaLabel="Aktifkan metode pembayaran Kartu / EDC"
              />
            </div>

            {methods.card.enabled && (
              <div className="pt-3 border-t border-[#E9E4F5] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pm-card-bank"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    Info Bank / Terminal EDC
                  </label>
                  <input
                    id="pm-card-bank"
                    type="text"
                    value={methods.card.bankInfo}
                    onChange={(e) =>
                      setMethods((prev) => ({
                        ...prev,
                        card: { ...prev.card, bankInfo: e.target.value },
                      }))
                    }
                    placeholder="Contoh: EDC BCA / Mandiri"
                    className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="pm-card-note"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    Catatan Kasir / Struk
                  </label>
                  <input
                    id="pm-card-note"
                    type="text"
                    value={methods.card.note}
                    onChange={(e) =>
                      setMethods((prev) => ({
                        ...prev,
                        card: { ...prev.card, note: e.target.value },
                      }))
                    }
                    placeholder="Contoh: Simpan struk merchant EDC."
                    className="w-full rounded-xl border border-[#E9E4F5] bg-white px-3.5 py-2 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-[#E9E4F5] flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
          >
            Simpan Metode Pembayaran
          </button>
        </div>
      </div>
    </section>
  );
}
