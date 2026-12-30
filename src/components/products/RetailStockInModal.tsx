import { useEffect, useMemo, useState } from 'react';
import { Printer, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import type { Product } from '../../types/pos';
import type { CategoryItem } from '../../utils/categoryService';
import {
  createProduct,
  isSkuDuplicate,
  recordStockIn,
} from '../../utils/stockService';
import { formatTaxRateLabel, getPriceWithTax } from '../../utils/taxUtils';
import { handleTitleCaseChange } from '../../utils/textFormat';

export interface RetailStockInSavedPayload {
  product: Product;
  addedQty: number;
  expiryDate?: string;
  openPrint: boolean;
}

export interface RetailStockInModalProps {
  open: boolean;
  retailProducts: Product[];
  categories: CategoryItem[];
  onClose: () => void;
  onSaved: (payload: RetailStockInSavedPayload) => void;
}

type ModalMode = 'new' | 'restock';

function parseDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatThousands(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  return value.toLocaleString('id-ID');
}

function getTodayBatchCode(): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `B-${yyyy}${mm}${dd}`;
}

function generateUniqueSku(productName: string): string {
  const letters = productName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  const prefix = letters.length >= 2 ? letters : 'PRD';

  for (let seq = 1; seq <= 9999; seq += 1) {
    const candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
    if (!isSkuDuplicate(candidate)) {
      return candidate;
    }
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

export function RetailStockInModal({
  open,
  retailProducts,
  categories,
  onClose,
  onSaved,
}: RetailStockInModalProps) {
  const { user } = useAuth();
  const { settings } = useSettings();
  const isTaxActive = Boolean(settings.taxEnabled && settings.taxRate > 0);
  const taxRateLabel = formatTaxRateLabel(settings.taxRate);
  const isSupervisor = user?.role === 'supervisor';
  const hasRetailProducts = retailProducts.length > 0;

  const [mode, setMode] = useState<ModalMode>(() =>
    hasRetailProducts ? 'restock' : 'new',
  );

  // State — Produk Baru
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [sku, setSku] = useState('');
  const [priceText, setPriceText] = useState('');

  // State — Restok Lama
  const [selectedProductId, setSelectedProductId] = useState('');

  // State — Bersama
  const [costPriceText, setCostPriceText] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [note, setNote] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const retailCategories = useMemo(
    () => categories.filter((cat) => cat.scope !== 'cafe'),
    [categories],
  );

  const resetFormFields = (targetMode: ModalMode) => {
    setName('');
    setCategory(retailCategories[0]?.name ?? '');
    setSku('');
    setPriceText('');
    setQtyText('');
    setExpiryDate('');
    setNote('');
    setSubmitError(null);

    if (targetMode === 'restock' && retailProducts.length > 0) {
      const first = retailProducts[0];
      setSelectedProductId(first.id);
      setCostPriceText(
        isSupervisor && first.costPrice && first.costPrice > 0
          ? formatThousands(first.costPrice)
          : '',
      );
    } else {
      setSelectedProductId('');
      setCostPriceText('');
    }
  };

  useEffect(() => {
    if (!open) return;
    const defaultMode: ModalMode = retailProducts.length === 0 ? 'new' : 'restock';
    setMode(defaultMode);
    resetFormFields(defaultMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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

  const handleModeChange = (nextMode: ModalMode) => {
    if (nextMode === 'restock' && !hasRetailProducts) return;
    if (nextMode === mode) return;
    setMode(nextMode);
    resetFormFields(nextMode);
  };

  const selectedProduct = useMemo(
    () => retailProducts.find((p) => p.id === selectedProductId) ?? null,
    [retailProducts, selectedProductId],
  );

  const handleSelectExistingProduct = (nextId: string) => {
    setSelectedProductId(nextId);
    setSubmitError(null);
    const found = retailProducts.find((p) => p.id === nextId);
    if (isSupervisor) {
      setCostPriceText(
        found && found.costPrice && found.costPrice > 0
          ? formatThousands(found.costPrice)
          : '',
      );
    }
  };

  const handlePriceChange = (raw: string) => {
    const num = parseDigits(raw);
    setPriceText(formatThousands(num));
  };

  const handleCostPriceChange = (raw: string) => {
    const num = parseDigits(raw);
    setCostPriceText(formatThousands(num));
  };

  const handleQtyChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      setQtyText('');
      return;
    }
    const num = Number.parseInt(digits, 10);
    setQtyText(num > 0 ? String(num) : '');
  };

  const handleAutoSku = () => {
    const generated = generateUniqueSku(name);
    setSku(generated);
    setSubmitError(null);
  };

  const price = parseDigits(priceText);
  const costPrice = parseDigits(costPriceText);
  const qty = parseDigits(qtyText);

  const skuTrimmed = sku.trim().toUpperCase();
  const skuDuplicate = useMemo(() => {
    if (mode !== 'new' || !skuTrimmed) return false;
    return isSkuDuplicate(skuTrimmed);
  }, [mode, skuTrimmed]);

  const canSubmit = useMemo(() => {
    if (qty < 1) return false;
    if (mode === 'new') {
      return (
        name.trim() !== '' &&
        skuTrimmed !== '' &&
        !skuDuplicate &&
        category.trim() !== '' &&
        price > 0
      );
    }
    return selectedProductId !== '' && selectedProduct !== null;
  }, [qty, mode, name, skuTrimmed, skuDuplicate, category, price, selectedProductId, selectedProduct]);

  const handleSave = (openPrint: boolean) => {
    if (!canSubmit) return;
    setSubmitError(null);

    const batchCode = getTodayBatchCode();
    const validCostPrice = isSupervisor && costPrice > 0 ? costPrice : undefined;
    const trimmedNote = note.trim() || undefined;
    const trimmedExpiry = expiryDate.trim() || undefined;
    const actorName = user?.displayLabel ?? user?.name ?? 'Kasir';

    try {
      let targetProductId = selectedProductId;

      if (mode === 'new') {
        if (isSkuDuplicate(skuTrimmed)) {
          setSubmitError(
            'SKU sudah dipakai produk lain. Gunakan SKU berbeda untuk barang/ukuran berbeda.',
          );
          return;
        }
        const createdList = createProduct({
          name: name.trim(),
          category: category.trim(),
          sku: skuTrimmed,
          price,
          costPrice: validCostPrice,
          minStock: 5,
          stock: 0,
          isActive: true,
          restockType: 'pcs',
          variantGroups: [],
          labelStatus: 'unprinted',
        });
        const created = createdList[0];
        if (!created) {
          throw new Error('Gagal membuat produk retail baru.');
        }
        targetProductId = created.id;
      }

      const { products: updatedProducts } = recordStockIn({
        productId: targetProductId,
        qty,
        entryQty: qty,
        entryUnit: 'pcs',
        expiredAt: trimmedExpiry,
        batchCode,
        costPrice: validCostPrice,
        note: trimmedNote,
        actorName,
        labelStatus: 'unprinted',
      });

      const savedProduct = updatedProducts.find((p) => p.id === targetProductId);
      if (!savedProduct) {
        throw new Error('Produk gagal ditemukan setelah disimpan.');
      }

      onSaved({
        product: savedProduct,
        addedQty: qty,
        expiryDate: trimmedExpiry,
        openPrint,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal menyimpan data barang masuk.',
      );
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="retail-stock-in-title"
      onClick={onClose}
    >
      <div
        className="max-w-[520px] w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] shadow-2xl bg-white border border-[#E9E4F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 border-b border-[#E9E4F5] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="retail-stock-in-title"
              className="text-lg font-bold text-[#1F1633] tracking-tight"
            >
              Barang Masuk Retail
            </h2>
            <p className="text-xs text-[#6B6080] mt-0.5 leading-relaxed">
              Bongkar kemasan &amp; cek invoice fisik dulu, lalu ketik total PCS matang.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/70 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Mode Toggle */}
        <div className="shrink-0 px-5 pt-3.5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5]">
            <button
              type="button"
              onClick={() => handleModeChange('new')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'new'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              Produk Baru
            </button>
            <button
              type="button"
              disabled={!hasRetailProducts}
              title={!hasRetailProducts ? 'Belum ada produk retail' : undefined}
              onClick={() => handleModeChange('restock')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                mode === 'restock'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              Restok Lama
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-3.5">
          {submitError && (
            <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {submitError}
            </div>
          )}

          {mode === 'new' ? (
            <>
              {/* 1. Nama Produk */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Nama Produk <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleTitleCaseChange(e, setName)}
                  placeholder="Contoh: Sosis Sapi 500g"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                />
              </div>

              {/* 2. Kategori & SKU / Barcode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Kategori <span className="text-[#BE123C]">*</span>
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                  >
                    {retailCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    SKU / Barcode <span className="text-[#BE123C]">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => {
                        setSku(e.target.value.toUpperCase());
                        setSubmitError(null);
                      }}
                      placeholder="Scan atau ketik SKU"
                      className={`w-full h-10 pl-3 pr-16 rounded-xl border font-mono uppercase text-sm text-[#1F1633] placeholder:font-sans placeholder:normal-case placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:ring-2 transition-colors ${
                        skuDuplicate
                          ? 'border-[#E11D48] bg-[#FFF1F2]/60 focus:border-[#E11D48] focus:ring-[#E11D48]/15'
                          : 'border-[#E9E4F5] bg-[#F8F7FC] focus:border-[#6D28D9] focus:ring-[#6D28D9]/15'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleAutoSku}
                      className="absolute right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3E8FF] hover:bg-[#6D28D9] text-[#6D28D9] hover:text-white text-[11px] font-semibold transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Auto</span>
                    </button>
                  </div>
                </div>
              </div>

              {skuDuplicate ? (
                <p className="text-[11px] font-medium text-[#BE123C] -mt-2">
                  SKU sudah dipakai produk lain. Gunakan SKU berbeda untuk barang/ukuran berbeda.
                </p>
              ) : (
                <p className="text-[11px] text-[#6B6080] -mt-2">
                  1 SKU untuk 1 jenis/ukuran barang. Semua pcs yang sama memakai SKU ini.
                </p>
              )}

              {/* 3. Harga Jual (& Harga Beli khusus Supervisor) */}
              <div
                className={`grid grid-cols-1 ${
                  isSupervisor ? 'sm:grid-cols-2' : ''
                } gap-3`}
              >
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Harga Jual / pcs <span className="text-[#BE123C]">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={priceText}
                      onChange={(e) => handlePriceChange(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                    />
                  </div>
                  {isTaxActive && price > 0 && (
                    <p className="text-[11px] text-[#6D28D9] mt-1 tabular-nums">
                      Harga di label (+PPN {taxRateLabel}): Rp{' '}
                      {getPriceWithTax(price, isTaxActive, settings.taxRate).toLocaleString(
                        'id-ID',
                      )}
                    </p>
                  )}
                </div>

                {isSupervisor && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                      Harga Beli / pcs <span className="text-[#6B6080] font-normal">(opsional)</span>
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={costPriceText}
                        onChange={(e) => handleCostPriceChange(e.target.value)}
                        placeholder="0"
                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Jumlah Masuk (PCS) & Tanggal Expired */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Jumlah Masuk (PCS) <span className="text-[#BE123C]">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={qtyText}
                      onChange={(e) => handleQtyChange(e.target.value)}
                      placeholder="Contoh: 24"
                      className="w-full h-10 pl-3.5 pr-12 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                    />
                    <span className="absolute right-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                      pcs
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Tanggal Expired
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] tabular-nums focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                  />
                </div>
              </div>

              {/* 5. Catatan / Supplier */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Catatan / Supplier <span className="text-[#6B6080] font-normal">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => handleTitleCaseChange(e, setNote)}
                  placeholder="Contoh: Supplier Maju Jaya"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                />
              </div>
            </>
          ) : (
            <>
              {/* 1. Pilih Produk Retail */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Pilih Produk Retail <span className="text-[#BE123C]">*</span>
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleSelectExistingProduct(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                >
                  {retailProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku || '-'} • Stok: {p.stock} pcs)
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Strip Info Ringkas */}
              {selectedProduct && (
                <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl px-3.5 py-2.5 text-xs grid grid-cols-3 gap-2 tabular-nums">
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-[#6B6080] uppercase">SKU</p>
                    <p className="font-mono font-semibold text-[#1F1633] truncate mt-0.5">
                      {selectedProduct.sku || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium text-[#6B6080] uppercase">
                      Stok Saat Ini
                    </p>
                    <p className="font-bold text-[#1F1633] mt-0.5">
                      {selectedProduct.stock} pcs
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-medium text-[#6B6080] uppercase">
                      Harga Jual
                    </p>
                    <p className="font-bold text-[#1F1633] mt-0.5">
                      Rp {selectedProduct.price.toLocaleString('id-ID')} / pcs
                    </p>
                  </div>
                </div>
              )}

              {/* 3. Jumlah Masuk (PCS) & Tanggal Expired */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Jumlah Masuk (PCS) <span className="text-[#BE123C]">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={qtyText}
                      onChange={(e) => handleQtyChange(e.target.value)}
                      placeholder="Contoh: 24"
                      className="w-full h-10 pl-3.5 pr-12 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                    />
                    <span className="absolute right-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                      pcs
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Tanggal Expired
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] tabular-nums focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                  />
                </div>
              </div>

              {/* 4. Harga Beli / pcs (Khusus Supervisor) */}
              {isSupervisor && (
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Harga Beli / pcs <span className="text-[#6B6080] font-normal">(opsional)</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={costPriceText}
                      onChange={(e) => handleCostPriceChange(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* 5. Catatan / Supplier */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Catatan / Supplier <span className="text-[#6B6080] font-normal">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => handleTitleCaseChange(e, setNote)}
                  placeholder="Contoh: Supplier Maju Jaya"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                />
              </div>

              {/* 6. Strip Ungu Total Stok */}
              {selectedProduct && (
                <div className="bg-[#F3E8FF] text-[#5B21B6] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold tabular-nums">
                  <span>Total stok setelah masuk</span>
                  <span className="text-sm font-bold text-[#2E1065]">
                    {selectedProduct.stock + qty} pcs
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[#E9E4F5] bg-[#F8F7FC]/60 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => handleSave(false)}
            className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-[#1F1633] disabled:opacity-45 disabled:cursor-not-allowed text-xs sm:text-sm font-semibold transition-colors"
          >
            Simpan Saja
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => handleSave(true)}
            className="h-10 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors tabular-nums"
          >
            <Printer className="w-4 h-4" />
            <span>Simpan &amp; Cetak {qty > 0 ? `${qty} ` : ''}Label</span>
          </button>
        </div>
      </div>
    </div>
  );
}
