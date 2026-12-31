import { useEffect, useState } from 'react';
import { Phone, RotateCcw, Store } from 'lucide-react';
import { STORE_INSTAGRAM } from '../../config/storeConfig';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { DEFAULT_STORE_SETTINGS } from '../../types/settings';
import { handleTitleCaseChange, toTitleCase } from '../../utils/textFormat';

export function StoreProfilePanel() {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [storeName, setStoreName] = useState(settings.storeName);
  const [storeAddress, setStoreAddress] = useState(settings.storeAddress);
  const [storePhone, setStorePhone] = useState(settings.storePhone);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);

  useEffect(() => {
    setStoreName(settings.storeName);
    setStoreAddress(settings.storeAddress);
    setStorePhone(settings.storePhone);
    setReceiptFooter(settings.receiptFooter);
  }, [
    settings.storeName,
    settings.storeAddress,
    settings.storePhone,
    settings.receiptFooter,
  ]);

  const handleSave = () => {
    const cleanName = storeName.trim();
    if (!cleanName) {
      showToast('Nama toko wajib diisi.', 'warning');
      return;
    }

    updateSettings({
      storeName: cleanName,
      storeAddress: toTitleCase(storeAddress.trim()),
      storePhone: storePhone.trim(),
      receiptFooter: receiptFooter.trim(),
    });
    showToast('Profil toko berhasil disimpan.', 'success');
  };

  const handleResetDefault = () => {
    setStoreName(DEFAULT_STORE_SETTINGS.storeName);
    setStoreAddress(DEFAULT_STORE_SETTINGS.storeAddress);
    setStorePhone(DEFAULT_STORE_SETTINGS.storePhone);
    setReceiptFooter(DEFAULT_STORE_SETTINGS.receiptFooter);
  };

  return (
    <div className="lg:col-span-9 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Form Profil Toko */}
      <section className="xl:col-span-7 bg-white rounded-2xl border border-[#E9E4F5] p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Store className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-[#1F1633]">Profil Toko</h2>
            <p className="text-xs text-[#6B6080]">
              Informasi ini tampil otomatis di header &amp; footer struk transaksi.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-store-name"
              className="block text-xs font-semibold text-[#1F1633]"
            >
              Nama Toko <span className="text-[#BE123C]">*</span>
            </label>
            <input
              id="profile-store-name"
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Contoh: HENDHY'S BROWNIES"
              className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-store-address"
              className="block text-xs font-semibold text-[#1F1633]"
            >
              Alamat Toko
            </label>
            <textarea
              id="profile-store-address"
              rows={2}
              value={storeAddress}
              onChange={(e) => handleTitleCaseChange(e, setStoreAddress)}
              placeholder="Jl. Contoh No. 12, Medan"
              className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-store-phone"
              className="block text-xs font-semibold text-[#1F1633]"
            >
              Nomor Telepon / WhatsApp
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[#6B6080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="profile-store-phone"
                type="tel"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="0812-3456-7890"
                className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] pl-10 pr-3.5 py-2.5 text-sm text-[#1F1633] tabular-nums placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-receipt-footer"
              className="block text-xs font-semibold text-[#1F1633]"
            >
              Footer / Catatan Struk
            </label>
            <textarea
              id="profile-receipt-footer"
              rows={2}
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              placeholder="Terima kasih telah berbelanja!"
              className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all resize-none"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-[#E9E4F5] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-xs font-semibold text-[#6B6080] hover:text-[#1F1633] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
          >
            Simpan Profil Toko
          </button>
        </div>
      </section>

      {/* Pratinjau Header & Footer Struk */}
      <aside className="xl:col-span-5 bg-white rounded-2xl border border-[#E9E4F5] p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-bold text-[#1F1633]">Pratinjau Identitas Struk</h3>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
            Live
          </span>
        </div>

        <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-2xl p-5 flex items-center justify-center">
          <div className="receipt-zig-zag bg-white w-full max-w-[270px] shadow-sm px-4 py-5 font-mono text-[11px] leading-relaxed text-[#1F1633] text-center space-y-1">
            {settings.showLogoOnReceipt && (
              <div className="w-8 h-8 mx-auto rounded-full border border-[#1F1633] flex items-center justify-center text-sm font-bold mb-1.5">
                {(storeName.trim().charAt(0) || 'H').toUpperCase()}
              </div>
            )}
            <p className="font-bold text-[12px] tracking-wide break-words">
              {storeName.trim() || 'NAMA TOKO'}
            </p>
            {storeAddress.trim() && (
              <p className="text-[10.5px] text-[#6B6080] break-words">
                {storeAddress.trim()}
              </p>
            )}
            {storePhone.trim() && (
              <p className="text-[10.5px] text-[#6B6080] tabular-nums">{storePhone.trim()}</p>
            )}

            <div className="border-t border-dashed border-[#D8D1EA] my-3" />

            <p className="text-[10px] text-[#6B6080] italic">... daftar item transaksi ...</p>

            <div className="border-t border-dashed border-[#D8D1EA] my-3" />

            {receiptFooter.trim() && (
              <p className="text-[10.5px] text-[#6B6080] break-words">
                {receiptFooter.trim()}
              </p>
            )}
            <p className="text-[10.5px] text-[#6B6080]">IG: {STORE_INSTAGRAM}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
