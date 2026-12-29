import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, Printer, X } from 'lucide-react';
import { STORE_NAME } from '../../config/storeConfig';
import { useSettings } from '../../context/SettingsContext';
import type { Product } from '../../types/pos';
import { encodeCode128B, getBarcodeBars } from '../../utils/barcodeGenerator';
import { formatTaxRateLabel, getPriceWithTax } from '../../utils/taxUtils';

const LABELS_PER_PAGE = 12;
const MAX_PRINT_QTY = 1000;

export interface QuickLabelPrintModalProps {
  open: boolean;
  product: Product | null;
  initialQty: number;
  expiryDate?: string;
  mode: 'initial' | 'reprint';
  onClose: () => void;
  onPrinted: (qty: number) => void;
}

function formatExpiryShort(expiredAt?: string): string | null {
  if (!expiredAt) return null;
  const datePart = expiredAt.split('T')[0];
  const parts = datePart.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    if (year && month && day) {
      return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year.slice(-2)}`;
    }
  }
  const parsed = new Date(expiredAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yy = String(parsed.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function BarcodeSvg({ sku, className = 'w-full h-10 my-1.5' }: { sku: string; className?: string }) {
  const { bitsLength, bars } = useMemo(() => {
    const encoded = encodeCode128B(sku.trim());
    return {
      bitsLength: encoded.length,
      bars: getBarcodeBars(encoded),
    };
  }, [sku]);

  if (bitsLength === 0) return null;

  return (
    <svg
      viewBox={`0 0 ${bitsLength} 36`}
      preserveAspectRatio="none"
      className={className}
      aria-label={`Barcode ${sku}`}
    >
      {bars.map((bar) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={0}
          width={bar.width}
          height={36}
          fill="#000000"
        />
      ))}
    </svg>
  );
}

export function QuickLabelPrintModal({
  open,
  product,
  initialQty,
  expiryDate,
  mode,
  onClose,
  onPrinted,
}: QuickLabelPrintModalProps) {
  const { settings } = useSettings();
  const isTaxActive = Boolean(settings.taxEnabled && settings.taxRate > 0);
  const taxRateLabel = formatTaxRateLabel(settings.taxRate);

  const effectiveExpiry = expiryDate || product?.expiredAt;
  const formattedExpiry = formatExpiryShort(effectiveExpiry);
  const storeName = STORE_NAME.trim() || "Hendhy's Brownies";

  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showExpiry, setShowExpiry] = useState(Boolean(effectiveExpiry));
  const [qtyText, setQtyText] = useState(() => String(Math.max(1, Math.floor(initialQty || 1))));

  useEffect(() => {
    if (!open || !product) return;
    const safeInitial = Math.min(MAX_PRINT_QTY, Math.max(1, Math.floor(initialQty || 1)));
    setQtyText(String(safeInitial));
    setShowStoreName(true);
    setShowPrice(true);
    setShowExpiry(Boolean(expiryDate || product.expiredAt));
  }, [open, product, initialQty, expiryDate]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-labels');
    };
  }, []);

  const qty = useMemo(() => {
    const parsed = Number.parseInt(qtyText.replace(/\D/g, ''), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return 1;
    return Math.min(MAX_PRINT_QTY, parsed);
  }, [qtyText]);

  const handleQtyInputChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      setQtyText('');
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    setQtyText(String(Math.min(MAX_PRINT_QTY, parsed)));
  };

  const handleQtyBlur = () => {
    setQtyText(String(qty));
  };

  const handleAdjustQty = (delta: number) => {
    const next = Math.min(MAX_PRINT_QTY, Math.max(1, qty + delta));
    setQtyText(String(next));
  };

  const handlePrint = () => {
    if (!product || !product.sku?.trim()) return;
    const printCount = qty;
    document.body.classList.add('printing-labels');
    window.addEventListener(
      'afterprint',
      () => {
        document.body.classList.remove('printing-labels');
      },
      { once: true },
    );
    requestAnimationFrame(() => {
      window.print();
      onPrinted(printCount);
    });
  };

  const stickerPages = useMemo(() => {
    if (!open || !product) return [];
    const keys = Array.from({ length: qty }, (_, idx) => `${product.id}-${idx}`);
    const pages: string[][] = [];
    for (let i = 0; i < keys.length; i += LABELS_PER_PAGE) {
      pages.push(keys.slice(i, i + LABELS_PER_PAGE));
    }
    return pages;
  }, [open, product, qty]);

  if (!open || !product) return null;

  const hasSku = Boolean(product.sku?.trim());

  return (
    <>
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-label-print-title"
        onClick={onClose}
      >
        <div
          className="max-w-[440px] w-full rounded-[20px] shadow-2xl p-5 space-y-4 bg-white border border-[#E9E4F5] max-h-[90dvh] overflow-y-auto overscroll-contain"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <h2
              id="quick-label-print-title"
              className="text-base sm:text-lg font-bold text-[#1F1633] tracking-tight"
            >
              {mode === 'initial' ? 'Cetak Label Barang Masuk' : 'Cetak Ulang Label'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal cetak label"
              className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/70 flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Info Banner */}
          {mode === 'initial' ? (
            <div className="rounded-xl bg-[#D1FAE5] text-[#047857] px-3.5 py-2.5 text-xs font-medium leading-relaxed">
              Stok +{initialQty} pcs sudah tersimpan di Produk Retail. Siap mencetak stiker untuk
              SKU <span className="font-mono font-bold">{product.sku}</span>.
            </div>
          ) : (
            <div className="rounded-xl bg-[#FEF3C7] text-[#B45309] px-3.5 py-2.5 text-xs font-medium leading-relaxed">
              Mode cetak ulang: mencetak stiker di sini tidak menambah atau mengubah stok di sistem.
            </div>
          )}

          {/* Pratinjau 1 Stiker */}
          <div className="rounded-2xl bg-[#F8F7FC] border border-[#E9E4F5] p-3.5 space-y-3">
            <div className="bg-white border border-dashed border-[#6D28D9]/45 rounded-xl p-3 text-center max-w-[240px] mx-auto">
              {showStoreName && (
                <p className="text-[9px] uppercase tracking-wider text-[#6B6080] font-semibold truncate">
                  {storeName}
                </p>
              )}
              <p className="text-xs font-bold text-[#1F1633] leading-tight line-clamp-2 mt-0.5">
                {product.name}
              </p>
              {hasSku ? (
                <BarcodeSvg sku={product.sku} />
              ) : (
                <p className="text-[11px] text-[#BE123C] my-2">SKU belum diatur</p>
              )}
              <p className="text-[10px] font-mono tracking-widest text-[#1F1633]">
                {product.sku?.trim() || '-'}
              </p>
              {((showPrice && product.price > 0) || (showExpiry && formattedExpiry)) && (
                <div className="flex items-end justify-between text-[10px] mt-1 pt-1 border-t border-gray-200 tabular-nums gap-1">
                  {showPrice && product.price > 0 ? (
                    <div className="text-left leading-none">
                      <span className="font-bold text-[#1F1633] block">
                        Rp{' '}
                        {getPriceWithTax(
                          product.price,
                          isTaxActive,
                          settings.taxRate,
                        ).toLocaleString('id-ID')}
                      </span>
                      {isTaxActive && (
                        <span className="text-[7px] leading-none text-[#4B5563] block mt-0.5">
                          Incl. PPN {taxRateLabel}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                  <span className="text-[#6B6080] whitespace-nowrap">
                    {showExpiry && formattedExpiry ? `EXP: ${formattedExpiry}` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Opsi Tampilan Stiker */}
            <div className="flex items-center justify-center flex-wrap gap-3.5 text-xs text-[#1F1633]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showStoreName}
                  onChange={(e) => setShowStoreName(e.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Nama Toko</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(e) => setShowPrice(e.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Harga</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showExpiry}
                  onChange={(e) => setShowExpiry(e.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Tgl. Expired</span>
              </label>
            </div>

            {isTaxActive && (
              <p className="text-[11px] text-[#6D28D9] bg-[#F3E8FF]/70 rounded-lg px-2.5 py-1.5 text-center font-medium">
                Harga label otomatis +PPN {taxRateLabel}
              </p>
            )}
          </div>

          {/* Format Cetak */}
          <div className="space-y-1.5">
            <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[#6B6080]">Format Cetak</span>
                <span className="font-bold text-[#1F1633] truncate">
                  A4 Grid (12 label/hal)
                </span>
              </div>
              <span className="bg-[#F3E8FF] text-[#6D28D9] font-semibold px-2 py-0.5 rounded-full text-[11px] tabular-nums shrink-0 whitespace-nowrap">
                Estimasi {Math.ceil(qty / LABELS_PER_PAGE)} hal
              </span>
            </div>
            <p className="text-[11px] text-[#6B6080]">
              Susunan 6 kiri × 6 kanan dengan jarak gunting. Gunakan kertas A4 &amp; skala 100%.
            </p>
          </div>

          {/* Jumlah Stiker */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#1F1633]">Jumlah Stiker</span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleAdjustQty(-1)}
                disabled={qty <= 1}
                aria-label="Kurangi jumlah stiker"
                className="w-9 h-9 rounded-xl border border-[#E9E4F5] bg-white hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-40 flex items-center justify-center text-[#1F1633] transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={qtyText}
                onChange={(e) => handleQtyInputChange(e.target.value)}
                onBlur={handleQtyBlur}
                aria-label="Jumlah stiker"
                className="w-20 h-9 text-center rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-bold text-[#1F1633] tabular-nums focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
              <button
                type="button"
                onClick={() => handleAdjustQty(1)}
                disabled={qty >= MAX_PRINT_QTY}
                aria-label="Tambah jumlah stiker"
                className="w-9 h-9 rounded-xl border border-[#E9E4F5] bg-white hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-40 flex items-center justify-center text-[#1F1633] transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-2 border-t border-[#E9E4F5] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-[#1F1633] text-xs sm:text-sm font-semibold transition-colors"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={!hasSku}
              onClick={handlePrint}
              className="h-10 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors tabular-nums"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak {qty} Label</span>
            </button>
          </div>
        </div>
      </div>

      {/* Portal Area Cetak Khusus A4 Grid */}
      {hasSku &&
        createPortal(
          <div
            className="hidden print-only-labels"
            data-paper-size="a4"
            aria-hidden="true"
          >
            {stickerPages.map((pageKeys, pageIndex) => (
              <div key={`page-${pageIndex}`} className="label-a4-page">
                {pageKeys.map((key) => (
                  <div key={key} className="label-a4-card">
                    {showStoreName && (
                      <div className="text-[8pt] uppercase tracking-wider font-semibold">
                        {storeName}
                      </div>
                    )}
                    <div className="text-[9.5pt] font-bold leading-tight mt-0.5">
                      {product.name}
                    </div>
                    <BarcodeSvg sku={product.sku} className="w-full h-9 my-1" />
                    <div className="text-[8.5pt] font-mono tracking-widest">
                      {product.sku.trim()}
                    </div>
                    {((showPrice && product.price > 0) || (showExpiry && formattedExpiry)) && (
                      <div className="flex items-end justify-between text-[8.5pt] mt-1 pt-1 border-t border-black/30 tabular-nums gap-1">
                        {showPrice && product.price > 0 ? (
                          <div className="text-left leading-none">
                            <span className="font-bold block">
                              Rp{' '}
                              {getPriceWithTax(
                                product.price,
                                isTaxActive,
                                settings.taxRate,
                              ).toLocaleString('id-ID')}
                            </span>
                            {isTaxActive && (
                              <span className="text-[7px] leading-none text-[#4B5563] block mt-0.5">
                                Incl. PPN {taxRateLabel}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span />
                        )}
                        <span className="whitespace-nowrap">
                          {showExpiry && formattedExpiry ? `EXP: ${formattedExpiry}` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
