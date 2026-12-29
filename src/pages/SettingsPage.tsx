import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  CreditCard,
  Database,
  Info,
  Percent,
  Printer,
  QrCode,
  ScanBarcode,
  ShieldCheck,
  Store,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { DatabaseCloudPanel } from '../components/settings/DatabaseCloudPanel';
import {
  STORE_INSTAGRAM,
  STORE_NAME,
  STORE_PHONE,
} from '../config/storeConfig';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { PaperWidthMm, StoreSettings } from '../types/settings';
import { formatRupiahNumber } from '../utils/currencyUtils';
import { handleTitleCaseChange, toTitleCase } from '../utils/textFormat';

type SettingsTabId =
  | 'profil'
  | 'pajak'
  | 'printer'
  | 'pembayaran'
  | 'pengguna'
  | 'database'
  | 'notifikasi';

interface SettingsNavItem {
  id: SettingsTabId;
  label: string;
  description: string;
  icon: LucideIcon;
}

const SETTINGS_NAV_ITEMS: readonly SettingsNavItem[] = [
  {
    id: 'profil',
    label: 'Profil Toko',
    description: 'Kelola nama toko, logo, alamat utama, kontak, dan jam operasional cabang.',
    icon: Store,
  },
  {
    id: 'pajak',
    label: 'Pajak & Biaya',
    description: 'Atur skema PPN, biaya layanan, serta pembulatan nominal transaksi.',
    icon: Percent,
  },
  {
    id: 'printer',
    label: 'Printer & Struk',
    description: 'Konfigurasi ukuran kertas thermal, tampilan struk, pajak, QRIS, dan scanner.',
    icon: Printer,
  },
  {
    id: 'pembayaran',
    label: 'Metode Pembayaran',
    description: 'Aktifkan atau nonaktifkan metode Tunai, QRIS, dan Kartu/EDC di kasir.',
    icon: CreditCard,
  },
  {
    id: 'pengguna',
    label: 'Pengguna & PIN',
    description: 'Kelola akun kasir, hak akses supervisor, dan ubah PIN otorisasi.',
    icon: Users,
  },
  {
    id: 'database',
    label: 'Database & Cloud',
    description: 'Sinkronisasi PostgreSQL 24 jam, kapasitas data, backup Excel/JSON, dan arsip pintar anti-penuh.',
    icon: Database,
  },
  {
    id: 'notifikasi',
    label: 'Notifikasi & Keamanan',
    description: 'Atur peringatan stok tipis, produk mendekati kedaluwarsa, dan kunci layar otomatis.',
    icon: ShieldCheck,
  },
];

const MAX_QRIS_SIZE_BYTES = 1024 * 1024; // 1 MB
const ALLOWED_QRIS_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const SAMPLE_ITEMS = [
  { label: '2x Double Beef Burger', amount: 70_000 },
  { label: '1x Fudgy Brownies', amount: 65_000 },
] as const;
const SAMPLE_SUBTOTAL = 135_000;

interface ToggleSwitchProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}

function ToggleSwitch({ id, checked, onChange, ariaLabel }: ToggleSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 ${
        checked ? 'bg-[#6D28D9]' : 'bg-[#D8D1EA]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

interface ReceiptPreviewContentProps {
  draft: StoreSettings;
  isPrint?: boolean;
}

function ReceiptPreviewContent({ draft, isPrint = false }: ReceiptPreviewContentProps) {
  const safeTaxRate = Number.isFinite(draft.taxRate)
    ? Math.min(100, Math.max(0, draft.taxRate))
    : 0;
  const taxAmount = draft.taxEnabled ? Math.round((SAMPLE_SUBTOTAL * safeTaxRate) / 100) : 0;
  const totalAmount = SAMPLE_SUBTOTAL + taxAmount;
  const mutedTextClass = isPrint ? 'text-black' : 'text-[#6B6080]';
  const dividerClass = isPrint
    ? 'border-t border-dashed border-black my-2'
    : 'border-t border-dashed border-[#D8D1EA] my-2.5';
  const solidDividerClass = isPrint
    ? 'border-t border-black my-1.5'
    : 'border-t border-[#D8D1EA] my-1.5';

  return (
    <div
      className={`font-mono text-[11px] leading-relaxed tabular-nums ${
        isPrint ? 'text-black w-full' : 'text-[#1F1633]'
      }`}
    >
      {/* Header Toko */}
      <div className="flex flex-col items-center text-center">
        {draft.showLogoOnReceipt && (
          <div
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-sm font-bold mb-1.5 ${
              isPrint ? 'border-black text-black' : 'border-[#1F1633] text-[#1F1633]'
            }`}
          >
            H
          </div>
        )}
        <p className="font-bold text-[12px] tracking-wide">{STORE_NAME}</p>
        {draft.storeAddress.trim() && (
          <p className={`text-[10.5px] break-words ${mutedTextClass}`}>
            {draft.storeAddress.trim()}
          </p>
        )}
        <p className={`text-[10.5px] ${mutedTextClass}`}>{STORE_PHONE}</p>
      </div>

      <div className={dividerClass} />

      {/* Meta Contoh */}
      <div className="space-y-0.5 text-[10.5px]">
        <div className="flex items-center justify-between gap-2">
          <span>No: Pesanan 01</span>
          <span className="truncate">Kasir: Rina</span>
        </div>
        <div>Tipe: Bawa Pulang</div>
      </div>

      <div className={dividerClass} />

      {/* Item Contoh */}
      <div className="space-y-1.5">
        {SAMPLE_ITEMS.map((item) => (
          <div key={item.label} className="flex items-start justify-between gap-2">
            <span className="min-w-0 break-words">{item.label}</span>
            <span className="shrink-0 text-right">{formatRupiahNumber(item.amount)}</span>
          </div>
        ))}
      </div>

      <div className={dividerClass} />

      {/* Ringkasan */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span>Subtotal</span>
          <span>{formatRupiahNumber(SAMPLE_SUBTOTAL)}</span>
        </div>
        {draft.taxEnabled && (
          <div className="flex items-center justify-between gap-2">
            <span>PPN {safeTaxRate}%</span>
            <span>{formatRupiahNumber(taxAmount)}</span>
          </div>
        )}
        <div className={solidDividerClass} />
        <div className="flex items-center justify-between gap-2 font-bold text-[12px]">
          <span>TOTAL</span>
          <span>{formatRupiahNumber(totalAmount)}</span>
        </div>
      </div>

      <div className={dividerClass} />

      {/* Footer */}
      <div className={`text-center space-y-0.5 text-[10.5px] ${mutedTextClass}`}>
        {draft.receiptFooter.trim() && (
          <p className="break-words">{draft.receiptFooter.trim()}</p>
        )}
        <p>IG: {STORE_INSTAGRAM}</p>
      </div>
    </div>
  );
}

const VALID_SETTINGS_TABS = new Set<SettingsTabId>([
  'profil',
  'pajak',
  'printer',
  'pembayaran',
  'pengguna',
  'database',
  'notifikasi',
]);

function resolveTabParam(param: string | null): SettingsTabId {
  if (param && VALID_SETTINGS_TABS.has(param as SettingsTabId)) {
    return param as SettingsTabId;
  }
  return 'printer';
}

export default function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
    resolveTabParam(searchParams.get('tab')),
  );
  const [draft, setDraft] = useState<StoreSettings>(settings);
  const qrisInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && VALID_SETTINGS_TABS.has(tabFromUrl as SettingsTabId)) {
      setActiveTab(tabFromUrl as SettingsTabId);
    }
  }, [searchParams]);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const activeNavItem =
    SETTINGS_NAV_ITEMS.find((item) => item.id === activeTab) ?? SETTINGS_NAV_ITEMS[2];

  const handlePaperWidthChange = (width: PaperWidthMm) => {
    setDraft((prev) => ({ ...prev, paperWidthMm: width }));
  };

  const handleTaxRateChange = (raw: string) => {
    if (raw.trim() === '') {
      setDraft((prev) => ({ ...prev, taxRate: 0 }));
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    setDraft((prev) => ({ ...prev, taxRate: Math.min(100, Math.max(0, parsed)) }));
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
        setDraft((prev) => ({
          ...prev,
          qrisImageUrl: reader.result as string,
          qrisFileName: file.name,
        }));
      }
    };
    reader.onerror = () => {
      showToast('Gagal membaca file gambar QRIS.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveQris = () => {
    setDraft((prev) => ({ ...prev, qrisImageUrl: '', qrisFileName: '' }));
  };

  const handleTestPrint = () => {
    window.print();
  };

  const handleSave = () => {
    updateSettings({
      ...draft,
      storeAddress: toTitleCase(draft.storeAddress.trim()),
      receiptFooter: toTitleCase(draft.receiptFooter.trim()),
    });
    showToast('Pengaturan berhasil disimpan.', 'success');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8F7FC] font-sans">
      <div className="max-w-[1440px] mx-auto p-4 sm:p-5 lg:p-6 space-y-5">
        {/* Header Halaman */}
        <header>
          <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
            Pengaturan
          </h1>
          <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
            Kelola konfigurasi toko, perangkat kasir, serta akses pengguna &amp; PIN
          </p>
        </header>

        {/* Layout 3 Kolom Responsif */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Kolom 1: Navigasi Dalam */}
          <nav
            aria-label="Menu pengaturan"
            className="lg:col-span-3 bg-white rounded-2xl border border-[#E9E4F5] p-3 space-y-1 shadow-sm"
          >
            {SETTINGS_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#F3E8FF] text-[#6D28D9] font-semibold'
                      : 'text-[#6B6080] hover:bg-[#F8F7FC] hover:text-[#1F1633] font-medium'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? 'text-[#6D28D9]' : 'text-[#6B6080]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {activeTab === 'printer' ? (
            <>
              {/* Kolom 2: Form Pengaturan Printer & Struk */}
              <div className="lg:col-span-5 space-y-5">
                {/* Card 1: Konfigurasi Printer Thermal */}
                <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 space-y-5 shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                      <Printer className="w-[18px] h-[18px]" />
                    </span>
                    <div>
                      <h2 className="text-[15px] font-bold text-[#1F1633]">
                        Konfigurasi Printer Thermal
                      </h2>
                      <p className="text-xs text-[#6B6080]">
                        Sesuaikan ukuran kertas dan format cetak struk kasir.
                      </p>
                    </div>
                  </div>

                  {/* Segmented Toggle Ukuran Kertas */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-[#1F1633]">
                      Ukuran Kertas Thermal
                    </span>
                    <div
                      role="group"
                      aria-label="Ukuran kertas thermal"
                      className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5]"
                    >
                      {([58, 80] as const).map((width) => {
                        const active = draft.paperWidthMm === width;
                        return (
                          <button
                            key={width}
                            type="button"
                            onClick={() => handlePaperWidthChange(width)}
                            className={`py-2 px-3 rounded-lg text-xs font-bold tabular-nums transition-all duration-150 ${
                              active
                                ? 'bg-white text-[#6D28D9] shadow-sm border border-[#E9E4F5]'
                                : 'text-[#6B6080] hover:text-[#1F1633]'
                            }`}
                          >
                            {width} mm
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Toggles */}
                  <div className="space-y-3.5 pt-1 border-t border-[#E9E4F5]">
                    <div className="flex items-center justify-between gap-4">
                      <label htmlFor="toggle-auto-print" className="min-w-0 cursor-pointer">
                        <p className="text-sm font-semibold text-[#1F1633]">
                          Cetak Struk Otomatis Setelah Bayar
                        </p>
                        <p className="text-xs text-[#6B6080]">
                          Langsung kirim perintah cetak begitu transaksi lunas.
                        </p>
                      </label>
                      <ToggleSwitch
                        id="toggle-auto-print"
                        checked={draft.autoPrintReceipt}
                        onChange={(checked) =>
                          setDraft((prev) => ({ ...prev, autoPrintReceipt: checked }))
                        }
                        ariaLabel="Cetak Struk Otomatis Setelah Bayar"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <label htmlFor="toggle-show-logo" className="min-w-0 cursor-pointer">
                        <p className="text-sm font-semibold text-[#1F1633]">
                          Tampilkan Logo Toko di Struk
                        </p>
                        <p className="text-xs text-[#6B6080]">
                          Tampilkan monogram H di bagian atas header struk.
                        </p>
                      </label>
                      <ToggleSwitch
                        id="toggle-show-logo"
                        checked={draft.showLogoOnReceipt}
                        onChange={(checked) =>
                          setDraft((prev) => ({ ...prev, showLogoOnReceipt: checked }))
                        }
                        ariaLabel="Tampilkan Logo Toko di Struk"
                      />
                    </div>
                  </div>

                  {/* Input Header & Footer */}
                  <div className="space-y-3.5 pt-1 border-t border-[#E9E4F5]">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="input-store-address"
                        className="block text-xs font-semibold text-[#1F1633]"
                      >
                        Alamat / Header Struk
                      </label>
                      <input
                        id="input-store-address"
                        type="text"
                        value={draft.storeAddress}
                        onChange={(e) =>
                          handleTitleCaseChange(e, (formatted) =>
                            setDraft((prev) => ({ ...prev, storeAddress: formatted })),
                          )
                        }
                        placeholder="Jl. Contoh No. 12, Medan"
                        className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="input-receipt-footer"
                        className="block text-xs font-semibold text-[#1F1633]"
                      >
                        Pesan Footer Struk
                      </label>
                      <input
                        id="input-receipt-footer"
                        type="text"
                        value={draft.receiptFooter}
                        onChange={(e) =>
                          handleTitleCaseChange(e, (formatted) =>
                            setDraft((prev) => ({ ...prev, receiptFooter: formatted })),
                          )
                        }
                        placeholder="Terima kasih telah berbelanja!"
                        className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all"
                      />
                    </div>
                  </div>

                  {/* Tes Cetak */}
                  <button
                    type="button"
                    onClick={handleTestPrint}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F3E8FF]/60 hover:border-[#6D28D9]/50 text-[#5B21B6] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>Tes Cetak Struk</span>
                  </button>
                </section>

                {/* Card 2: Pajak & QRIS Statis */}
                <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 space-y-5 shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                      <Percent className="w-[18px] h-[18px]" />
                    </span>
                    <div>
                      <h2 className="text-[15px] font-bold text-[#1F1633]">
                        Pajak &amp; QRIS Statis
                      </h2>
                      <p className="text-xs text-[#6B6080]">
                        Atur perhitungan PPN dan gambar kode QRIS toko.
                      </p>
                    </div>
                  </div>

                  {/* PPN */}
                  <div className="flex items-center justify-between gap-4">
                    <label htmlFor="toggle-tax-enabled" className="min-w-0 cursor-pointer">
                      <p className="text-sm font-semibold text-[#1F1633]">Aktifkan PPN</p>
                      <p className="text-xs text-[#6B6080]">
                        Tambahkan pajak otomatis pada setiap pesanan.
                      </p>
                    </label>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="1"
                          value={draft.taxRate}
                          onChange={(e) => handleTaxRateChange(e.target.value)}
                          disabled={!draft.taxEnabled}
                          aria-label="Persentase PPN"
                          className="w-20 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] pl-3 pr-7 py-1.5 text-sm font-bold text-[#1F1633] text-right tabular-nums focus:outline-none focus:border-[#6D28D9] disabled:opacity-45"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-xs font-semibold text-[#6B6080]">
                          %
                        </span>
                      </div>
                      <ToggleSwitch
                        id="toggle-tax-enabled"
                        checked={draft.taxEnabled}
                        onChange={(checked) =>
                          setDraft((prev) => ({ ...prev, taxEnabled: checked }))
                        }
                        ariaLabel="Aktifkan PPN"
                      />
                    </div>
                  </div>

                  {/* Upload Gambar QRIS */}
                  <div className="space-y-2 pt-2 border-t border-[#E9E4F5]">
                    <span className="block text-xs font-semibold text-[#1F1633]">
                      Gambar QRIS Toko
                    </span>
                    <input
                      ref={qrisInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleQrisFileChange}
                      className="hidden"
                    />
                    <div className="rounded-xl border-2 border-dashed border-[#E9E4F5] bg-[#F8F7FC] p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {draft.qrisImageUrl ? (
                          <img
                            src={draft.qrisImageUrl}
                            alt="Thumbnail QRIS"
                            className="w-12 h-12 rounded-lg object-contain bg-white border border-[#E9E4F5] p-1 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                            <QrCode className="w-6 h-6" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1F1633] truncate">
                            {draft.qrisImageUrl
                              ? draft.qrisFileName || 'Gambar QRIS aktif'
                              : 'Belum ada gambar QRIS'}
                          </p>
                          <p className="text-[11px] text-[#6B6080]">
                            PNG, JPG, WEBP • Maks 1 MB
                          </p>
                          {draft.qrisImageUrl && (
                            <button
                              type="button"
                              onClick={handleRemoveQris}
                              className="mt-0.5 text-[11px] font-semibold text-[#BE123C] hover:underline"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => qrisInputRef.current?.click()}
                        className="px-3 py-2 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F3E8FF]/60 hover:border-[#6D28D9]/40 text-xs font-semibold text-[#5B21B6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Ganti Gambar QRIS</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Card 3: Scanner & Perangkat */}
                <section className="bg-white rounded-2xl border border-[#E9E4F5] p-5 space-y-4 shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
                      <ScanBarcode className="w-[18px] h-[18px]" />
                    </span>
                    <div>
                      <h2 className="text-[15px] font-bold text-[#1F1633]">
                        Scanner &amp; Perangkat
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <label htmlFor="toggle-scanner-auto" className="min-w-0 cursor-pointer">
                      <p className="text-sm font-semibold text-[#1F1633]">
                        Barcode Scanner USB (Auto-Tambah saat Enter)
                      </p>
                      <p className="text-xs text-[#6B6080]">
                        Otomatis masukkan produk ke keranjang ketika barcode cocok.
                      </p>
                    </label>
                    <ToggleSwitch
                      id="toggle-scanner-auto"
                      checked={draft.scannerAutoAdd}
                      onChange={(checked) =>
                        setDraft((prev) => ({ ...prev, scannerAutoAdd: checked }))
                      }
                      ariaLabel="Barcode Scanner USB (Auto-Tambah saat Enter)"
                    />
                  </div>

                  <div className="flex items-start gap-2.5 rounded-xl bg-[#F3E8FF]/70 border border-[#E9E4F5] px-3.5 py-3 text-xs text-[#5B21B6]">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Agar struk langsung keluar ke printer thermal tanpa pop-up dialog, set
                      printer thermal sebagai <span className="font-semibold">default</span> dan
                      buka Chrome kasir dengan flag{' '}
                      <code className="px-1.5 py-0.5 rounded bg-white/80 font-mono text-[11px] font-semibold text-[#2E1065]">
                        --kiosk-printing
                      </code>
                      .
                    </p>
                  </div>
                </section>

                {/* Tombol Simpan Perubahan */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-6 py-3 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
                  >
                    Simpan Perubahan
                  </button>
                </div>
              </div>

              {/* Kolom 3: Pratinjau Struk Sticky */}
              <aside className="lg:col-span-4 lg:sticky lg:top-6">
                <div className="bg-white rounded-2xl border border-[#E9E4F5] p-5 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-bold text-[#1F1633] tabular-nums">
                      Pratinjau Struk ({draft.paperWidthMm}mm)
                    </h2>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                      Live
                    </span>
                  </div>

                  <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-2xl p-5 flex items-start justify-center min-h-[380px]">
                    <div
                      className={`receipt-zig-zag bg-white w-full shadow-sm px-4 pt-5 pb-6 relative transition-all duration-200 ${
                        draft.paperWidthMm === 58 ? 'max-w-[230px]' : 'max-w-[300px]'
                      }`}
                    >
                      <ReceiptPreviewContent draft={draft} />
                    </div>
                  </div>
                </div>
              </aside>
            </>
          ) : activeTab === 'database' ? (
            <DatabaseCloudPanel />
          ) : (
            /* Placeholder untuk tab lain */
            <section className="lg:col-span-9 bg-white rounded-2xl border border-[#E9E4F5] p-8 sm:p-10 shadow-sm flex flex-col items-center justify-center text-center min-h-[280px]">
              <div className="w-12 h-12 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center mb-3">
                <activeNavItem.icon className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-[#1F1633]">{activeNavItem.label}</h2>
              <p className="mt-1.5 text-sm text-[#6B6080] max-w-md leading-relaxed">
                {activeNavItem.description}
              </p>
              <span className="mt-4 px-3 py-1 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-xs font-semibold">
                Segera hadir di pembaruan berikutnya
              </span>
            </section>
          )}
        </div>
      </div>

      {/* Portal cetak 1 halaman khusus tab Printer & Struk */}
      {activeTab === 'printer' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="print-only-receipt hidden print:block"
            data-paper-width={draft.paperWidthMm}
          >
            <ReceiptPreviewContent draft={draft} isPrint />
          </div>,
          document.body,
        )}
    </div>
  );
}
