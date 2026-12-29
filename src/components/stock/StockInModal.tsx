import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { PackagePlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Product, RestockType } from '../../types/pos';
import { getCategories, type CategoryItem } from '../../utils/categoryService';
import {
  recordKarungSplit,
  recordStockIn,
  stripWeightSuffix,
  type PackSizeGrams,
} from '../../utils/stockService';
import { handleTitleCaseChange, toTitleCase } from '../../utils/textFormat';

const DISPLAY_UNIT = 'pcs';
const ENTRY_UNIT_OPTIONS = ['box', 'karung', 'pcs'] as const;
const PACK_SIZES: readonly PackSizeGrams[] = [250, 500, 1000];

const EMPTY_SPLIT_QTY: Record<PackSizeGrams, string> = {
  250: '',
  500: '',
  1000: '',
};

const AUTO_SPLIT_TARGET: Record<PackSizeGrams, string> = {
  250: '__auto__',
  500: '__auto__',
  1000: '__auto__',
};

const SIZE_PATTERNS: Record<PackSizeGrams, RegExp> = {
  250: /\b250\s*(?:g|gr|gram)\b/i,
  500: /\b500\s*(?:g|gr|gram)\b/i,
  1000: /\b(?:1\s*(?:kg|kilo)|1000\s*(?:g|gr|gram))\b/i,
};

function getPackBadgeLabel(size: PackSizeGrams): string {
  return size === 1000 ? '1 kg' : `${size}g`;
}

function getPackNameLabel(size: PackSizeGrams): string {
  return size === 1000 ? '1kg' : `${size}g`;
}

function formatGram(grams: number): string {
  if (grams >= 1000 && grams % 100 === 0) {
    return `${(grams / 1000).toLocaleString('id-ID')} kg`;
  }
  return `${grams.toLocaleString('id-ID')} g`;
}

function buildAutoSplitTargets(
  selected: Product | undefined,
  allProducts: Product[],
): Record<PackSizeGrams, string> {
  if (!selected) return { ...AUTO_SPLIT_TARGET };
  const baseNameLower = (stripWeightSuffix(selected.name) || selected.name).toLowerCase();
  const nextTargets: Record<PackSizeGrams, string> = { ...AUTO_SPLIT_TARGET };
  for (const size of PACK_SIZES) {
    const match = allProducts.find(
      (product) =>
        (stripWeightSuffix(product.name) || product.name).toLowerCase() === baseNameLower &&
        SIZE_PATTERNS[size].test(product.name),
    );
    nextTargets[size] = match ? match.id : '__auto__';
  }
  return nextTargets;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function resolveDefaultEntryUnit(
  product: Product | undefined,
  categories: CategoryItem[],
): RestockType {
  if (product?.restockType) return product.restockType;
  if (product) {
    const normalized = product.category.trim().toLowerCase();
    const matchedCat = categories.find(
      (cat) => cat.name.trim().toLowerCase() === normalized,
    );
    if (matchedCat?.defaultRestockType) return matchedCat.defaultRestockType;
  }
  return 'box';
}

function formatThousandsID(val: string | number): string {
  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

function parseThousandsID(val: string): number {
  return Number(val.replace(/\D/g, '')) || 0;
}

interface StockInModalProps {
  open: boolean;
  products: Product[];
  initialProductId?: string | null;
  onClose: () => void;
  onSaved: (
    updatedProducts: Product[],
    productName: string,
    qty: number,
    customToast?: string,
  ) => void;
}

export function StockInModal({
  open,
  products,
  initialProductId,
  onClose,
  onSaved,
}: StockInModalProps) {
  const { user } = useAuth();

  const [selectedProductId, setSelectedProductId] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [entryUnit, setEntryUnit] = useState<RestockType>('box');
  const [conversionFactor, setConversionFactor] = useState('');
  const [packWeight, setPackWeight] = useState('');
  const [splitQty, setSplitQty] = useState<Record<PackSizeGrams, string>>({
    ...EMPTY_SPLIT_QTY,
  });
  const [expiredAt, setExpiredAt] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [costPriceInput, setCostPriceInput] = useState('');
  const [note, setNote] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const categories = useMemo(
    () => (open ? getCategories() : []),
    [open],
  );

  const groupedProducts = useMemo(() => {
    const knownCategoryNames = new Set(
      categories.map((cat) => cat.name.trim().toLowerCase()),
    );
    const groups: Array<{ label: string; items: Product[] }> = [];

    for (const cat of categories) {
      const catKey = cat.name.trim().toLowerCase();
      const items = products.filter(
        (product) => product.category.trim().toLowerCase() === catKey,
      );
      if (items.length > 0) {
        groups.push({ label: cat.name, items });
      }
    }

    const others = products.filter(
      (product) => !knownCategoryNames.has(product.category.trim().toLowerCase()),
    );
    if (others.length > 0) {
      groups.push({ label: 'Lainnya', items: others });
    }

    return groups;
  }, [categories, products]);

  const resetConversionFields = () => {
    setConversionFactor('');
    setPackWeight('');
    setSplitQty({ ...EMPTY_SPLIT_QTY });
  };

  useEffect(() => {
    if (!open) return;

    const initialProduct =
      (initialProductId ? products.find((p) => p.id === initialProductId) : undefined) ??
      products[0];

    setSelectedProductId(initialProduct?.id ?? '');
    setQtyInput('');
    setEntryUnit(resolveDefaultEntryUnit(initialProduct, categories));
    resetConversionFields();
    setExpiredAt('');
    setBatchCode('');
    setCostPriceInput('');
    setNote('');
    setErrorMessage('');
  }, [open, initialProductId, products, categories]);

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

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const splitTarget = useMemo(
    () => buildAutoSplitTargets(selectedProduct ?? undefined, products),
    [selectedProduct, products],
  );

  if (!open) return null;

  const isDifferentUnit = entryUnit !== DISPLAY_UNIT;
  const isKarung = entryUnit === 'karung';
  const isBox = entryUnit === 'box';

  const rawQty = Number(qtyInput);
  const qtyNum = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 0;
  const rawPackWeight = Number(packWeight);
  const packWeightNum =
    Number.isFinite(rawPackWeight) && rawPackWeight > 0 ? rawPackWeight : 0;
  const rawCostPrice = parseThousandsID(costPriceInput);

  // Perhitungan mode box & pcs
  const parsedBoxFactor = Number(conversionFactor);
  const factor = isBox
    ? Number.isFinite(parsedBoxFactor) && parsedBoxFactor > 0
      ? parsedBoxFactor
      : 0
    : 1;
  const addedBaseQty = qtyNum > 0 && factor > 0 ? round2(qtyNum * factor) : 0;
  const costPerBaseUnit =
    rawCostPrice > 0 && factor > 0 ? Math.round(rawCostPrice / factor) : undefined;
  const currentStock = selectedProduct?.stock ?? 0;
  const nextStock = round2(currentStock + addedBaseQty);
  const isLowOrOut = selectedProduct ? selectedProduct.stock <= selectedProduct.minStock : false;

  // Perhitungan mode karung (3 ukuran: 250g, 500g, 1 kg)
  const baseName = selectedProduct
    ? stripWeightSuffix(selectedProduct.name) || selectedProduct.name
    : '';
  const totalGrams = Math.round(qtyNum * packWeightNum * 1000);
  const parsedSplitQty: Record<PackSizeGrams, number> = {
    250: Math.max(0, Math.floor(Number(splitQty[250]) || 0)),
    500: Math.max(0, Math.floor(Number(splitQty[500]) || 0)),
    1000: Math.max(0, Math.floor(Number(splitQty[1000]) || 0)),
  };
  const usedGrams =
    parsedSplitQty[250] * 250 + parsedSplitQty[500] * 500 + parsedSplitQty[1000] * 1000;
  const remainingGrams = totalGrams - usedGrams;
  const totalSplitPcs = parsedSplitQty[250] + parsedSplitQty[500] + parsedSplitQty[1000];
  const totalCost = rawCostPrice * qtyNum;
  const costPerGram = totalGrams > 0 && totalCost > 0 ? totalCost / totalGrams : 0;
  const costFor = (size: PackSizeGrams): number | undefined =>
    costPerGram > 0 ? Math.round(costPerGram * size) : undefined;

  const splitSummaryParts = PACK_SIZES.filter((size) => parsedSplitQty[size] > 0).map(
    (size) => `${parsedSplitQty[size]}×${getPackNameLabel(size)}`,
  );

  const isSubmitDisabled = !selectedProduct
    ? true
    : isKarung
      ? qtyNum <= 0 ||
        packWeightNum <= 0 ||
        totalSplitPcs <= 0 ||
        remainingGrams < 0
      : qtyNum <= 0 || (isDifferentUnit && factor <= 0);

  const handleProductChange = (nextProductId: string) => {
    setSelectedProductId(nextProductId);
    const nextProduct = products.find((p) => p.id === nextProductId);
    setEntryUnit(resolveDefaultEntryUnit(nextProduct, categories));
    resetConversionFields();
    setCostPriceInput('');
    setErrorMessage('');
  };

  const handleEntryUnitChange = (nextUnit: RestockType) => {
    setEntryUnit(nextUnit);
    resetConversionFields();
    setCostPriceInput(
      nextUnit === DISPLAY_UNIT && selectedProduct?.costPrice && selectedProduct.costPrice > 0
        ? formatThousandsID(selectedProduct.costPrice)
        : '',
    );
    setErrorMessage('');
  };

  const fillRemaining = (size: PackSizeGrams) => {
    const otherUsed = usedGrams - parsedSplitQty[size] * size;
    const avail = Math.max(0, totalGrams - otherUsed);
    setSplitQty((prev) => ({ ...prev, [size]: String(Math.floor(avail / size)) }));
    setErrorMessage('');
  };

  const distributeEvenly = () => {
    if (totalGrams < 250) return;
    const n1000 = Math.floor(totalGrams / 3 / 1000);
    const remAfter1000 = totalGrams - n1000 * 1000;
    const n500 = Math.floor(remAfter1000 / 2 / 500);
    const remAfter500 = remAfter1000 - n500 * 500;
    const n250 = Math.floor(remAfter500 / 250);
    setSplitQty({
      250: n250 ? String(n250) : '',
      500: n500 ? String(n500) : '',
      1000: n1000 ? String(n1000) : '',
    });
    setErrorMessage('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedProduct) {
      setErrorMessage('Pilih produk terlebih dahulu.');
      return;
    }
    if (qtyNum <= 0) {
      setErrorMessage('Jumlah masuk harus lebih dari 0.');
      return;
    }

    if (isKarung) {
      if (packWeightNum <= 0) {
        setErrorMessage('Masukkan berat per 1 karung terlebih dahulu.');
        return;
      }
      if (totalSplitPcs <= 0) {
        setErrorMessage('Masukkan minimal 1 ukuran kemasan hasil repack.');
        return;
      }
      if (remainingGrams < 0) {
        setErrorMessage('Total gram pembagian melebihi berat karung.');
        return;
      }

      try {
        const res = recordKarungSplit({
          baseProductId: selectedProduct.id,
          karungQty: qtyNum,
          weightPerKarungKg: packWeightNum,
          totalGrams,
          remainingGrams,
          splits: PACK_SIZES.map((size) => ({
            sizeGrams: size,
            qtyPcs: parsedSplitQty[size],
            targetProductId: splitTarget[size],
            costPricePerPcs: costFor(size),
          })),
          expiredAt: expiredAt || undefined,
          batchCode: batchCode || undefined,
          note: toTitleCase(note.trim()) || undefined,
          actorName: user?.displayLabel ?? 'Supervisor',
        });
        const newProductHint =
          res.createdNames.length > 0
            ? ` Atur harga jual ${res.createdNames.length} produk baru di Manajemen Produk.`
            : '';
        const customToast = `Repack ${qtyNum} karung berhasil: +${res.totalPcs} pcs (${res.summaryText}).${newProductHint}`;
        onSaved(res.products, baseName, res.totalPcs, customToast);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Gagal menyimpan repack karung.');
      }
      return;
    }

    if (isDifferentUnit && factor <= 0) {
      setErrorMessage('Lengkapi konversi satuan terlebih dahulu.');
      return;
    }

    const trimmedNote = toTitleCase(note.trim());
    const unitInfo = isBox
      ? `Masuk: ${qtyNum} box (Isi 1 box = ${round2(factor)} ${DISPLAY_UNIT})`
      : '';
    const finalNote = [unitInfo, trimmedNote].filter(Boolean).join(' • ') || undefined;

    try {
      const { products: updatedProducts } = recordStockIn({
        productId: selectedProduct.id,
        qty: addedBaseQty,
        expiredAt: expiredAt || undefined,
        batchCode: batchCode || undefined,
        costPrice: costPerBaseUnit,
        note: finalNote,
        entryQty: qtyNum,
        entryUnit,
        actorName: user?.displayLabel ?? 'Supervisor',
      });
      onSaved(updatedProducts, selectedProduct.name, addedBaseQty);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal menyimpan stok masuk.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-3 bg-[#1F1633]/55 backdrop-blur-sm font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-in-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[590px] max-h-[96dvh] overflow-hidden bg-white rounded-[20px] p-4 shadow-2xl border border-[#E9E4F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
              <PackagePlus className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="stock-in-modal-title"
                className="text-base sm:text-lg font-extrabold text-[#1F1633] leading-tight"
              >
                Catat Stok Masuk
              </h2>
              <p className="text-xs text-[#6B6080] mt-0.5">
                Tambahkan stok baru beserta tanggal kadaluarsa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* Pilih Produk */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="stock-in-product"
                className="block text-xs font-medium text-[#1F1633]"
              >
                Pilih Produk
              </label>
              {selectedProduct && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 tabular-nums ${
                    isLowOrOut
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-[#F3E8FF] text-[#6D28D9]'
                  }`}
                >
                  Stok saat ini: {selectedProduct.stock} {DISPLAY_UNIT}
                </span>
              )}
            </div>
            <select
              id="stock-in-product"
              value={selectedProductId}
              onChange={(e) => handleProductChange(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E9E4F5] text-sm font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
            >
              {groupedProducts.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} ({product.sku})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Jumlah Masuk, Berat 1 Karung (khusus karung), & Tanggal Expired */}
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              isKarung ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            <div>
              <label
                htmlFor="stock-in-qty"
                className="block text-xs font-medium text-[#1F1633] mb-1"
              >
                Jumlah Masuk <span className="text-[#E11D48]">*</span>
              </label>
              <div className="flex items-stretch rounded-xl bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 overflow-hidden">
                <input
                  id="stock-in-qty"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => {
                    setQtyInput(e.target.value);
                    setErrorMessage('');
                  }}
                  placeholder="0"
                  className="flex-1 min-w-0 px-3 py-1.5 text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                />
                <select
                  aria-label="Satuan masuk"
                  value={entryUnit}
                  onChange={(e) =>
                    handleEntryUnitChange(e.target.value as 'box' | 'karung' | 'pcs')
                  }
                  className="bg-[#F8F7FC] border-l border-[#E9E4F5] px-2.5 py-1.5 text-sm font-medium text-[#1F1633] focus:outline-none shrink-0 cursor-pointer"
                >
                  {ENTRY_UNIT_OPTIONS.map((unitOpt) => (
                    <option key={unitOpt} value={unitOpt}>
                      {unitOpt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isKarung && (
              <div>
                <label
                  htmlFor="stock-in-pack-weight"
                  className="block text-xs font-medium text-[#1F1633] mb-1"
                >
                  Berat 1 Karung <span className="text-[#E11D48]">*</span>
                </label>
                <div className="flex items-stretch rounded-xl bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 overflow-hidden">
                  <input
                    id="stock-in-pack-weight"
                    type="number"
                    min="0.01"
                    step="any"
                    inputMode="decimal"
                    value={packWeight}
                    onChange={(e) => {
                      setPackWeight(e.target.value);
                      setErrorMessage('');
                    }}
                    placeholder="mis. 10"
                    className="flex-1 min-w-0 px-3 py-1.5 text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                  />
                  <span className="px-2.5 py-1.5 text-xs font-medium text-[#6B6080] bg-[#F8F7FC] border-l border-[#E9E4F5] flex items-center shrink-0">
                    kg
                  </span>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="stock-in-expired"
                className="block text-xs font-medium text-[#1F1633] mb-1"
              >
                Tanggal Expired
              </label>
              <input
                id="stock-in-expired"
                type="date"
                value={expiredAt}
                onChange={(e) => setExpiredAt(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>
          </div>

          {/* Konversi Satuan Otomatis (karung / box) */}
          {isKarung && (
            <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl p-2.5 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center rounded-lg bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] shrink-0">
                    Bagi per Berat
                  </span>
                  {totalGrams > 0 && (
                    <span className="text-[11px] font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                      Total: {formatGram(totalGrams)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={distributeEvenly}
                    disabled={totalGrams < 250}
                    className="text-[11px] font-semibold text-[#6D28D9] hover:underline disabled:opacity-40 disabled:no-underline"
                  >
                    Bagi Rata
                  </button>
                  {(totalGrams > 0 || usedGrams > 0) && (
                    <span
                      className={`tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                        remainingGrams < 0
                          ? 'bg-[#FFE4E6] text-[#BE123C]'
                          : totalGrams > 0 && remainingGrams === 0
                            ? 'bg-[#D1FAE5] text-[#047857]'
                            : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {remainingGrams < 0
                        ? `Lebih ${formatGram(Math.abs(remainingGrams))}`
                        : totalGrams > 0 && remainingGrams === 0
                          ? 'Pas (0 g)'
                          : `Sisa ${formatGram(remainingGrams)}`}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                {PACK_SIZES.map((size) => {
                  const badgeLabel = getPackBadgeLabel(size);
                  const sizeLabel = getPackNameLabel(size);
                  const targetId = splitTarget[size];
                  const targetProduct =
                    targetId !== '__auto__'
                      ? products.find((p) => p.id === targetId) ?? null
                      : null;

                  return (
                    <div
                      key={size}
                      className="grid grid-cols-[52px_1fr_92px_46px] items-center gap-1.5"
                    >
                      <span className="font-semibold text-[#1F1633] text-center bg-white border border-[#E9E4F5] rounded-lg py-1 tabular-nums">
                        {badgeLabel}
                      </span>

                      <div className="bg-white border border-[#E9E4F5] rounded-lg px-2.5 py-1 text-[11px] flex items-center justify-between gap-1.5 min-w-0">
                        <span className="truncate font-medium text-[#1F1633]">
                          {baseName} {sizeLabel}
                        </span>
                        {targetProduct ? (
                          <span className="shrink-0 text-[10px] text-[#6B6080] tabular-nums">
                            {targetProduct.stock} {DISPLAY_UNIT}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[10px] font-semibold text-[#6D28D9] bg-[#F3E8FF] px-1.5 py-0.5 rounded">
                            + Baru
                          </span>
                        )}
                      </div>

                      <div className="flex items-center bg-white border border-[#E9E4F5] rounded-lg overflow-hidden focus-within:border-[#6D28D9]">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Jumlah pcs ukuran ${badgeLabel}`}
                          value={splitQty[size]}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            setSplitQty((prev) => ({ ...prev, [size]: digits }));
                            setErrorMessage('');
                          }}
                          placeholder="0"
                          className="w-full min-w-0 text-center text-xs font-semibold text-[#1F1633] py-1 tabular-nums focus:outline-none"
                        />
                        <span className="px-1.5 text-[10px] text-[#6B6080] bg-[#F8F7FC] border-l border-[#E9E4F5] py-1 shrink-0">
                          {DISPLAY_UNIT}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => fillRemaining(size)}
                        disabled={totalGrams < size}
                        className="text-[11px] font-medium py-1 rounded-lg border border-[#E9E4F5] bg-white text-[#6D28D9] hover:bg-[#F3E8FF] disabled:opacity-40 transition-colors"
                      >
                        Sisa
                      </button>
                    </div>
                  );
                })}
              </div>

              {costPerGram > 0 && (
                <p className="text-[10.5px] text-[#6B6080] tabular-nums truncate">
                  Modal/pcs: 250g Rp {(costFor(250) ?? 0).toLocaleString('id-ID')} • 500g Rp{' '}
                  {(costFor(500) ?? 0).toLocaleString('id-ID')} • 1kg Rp{' '}
                  {(costFor(1000) ?? 0).toLocaleString('id-ID')}
                </p>
              )}
            </div>
          )}

          {isBox && (
            <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl p-2.5 sm:p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-lg bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] shrink-0">
                  Bagi Per PCS
                </span>
                {qtyNum > 0 && factor > 0 && (
                  <p className="text-[11px] text-[#6D28D9] font-medium tabular-nums truncate">
                    Hasil: {qtyNum} box × {round2(factor)} {DISPLAY_UNIT} = {addedBaseQty}{' '}
                    {DISPLAY_UNIT}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="stock-in-box-factor" className="font-medium text-[#1F1633]">
                    Isi 1 BOX
                  </label>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <input
                      id="stock-in-box-factor"
                      type="number"
                      min="1"
                      step="any"
                      aria-label="Isi 1 BOX"
                      value={conversionFactor}
                      onChange={(e) => {
                        setConversionFactor(e.target.value);
                        setErrorMessage('');
                      }}
                      placeholder="mis. 12"
                      className="w-24 text-center font-semibold text-[#1F1633] tabular-nums bg-white border border-[#E9E4F5] rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#6D28D9]"
                    />
                    <span className="text-[#6B6080] font-medium">{DISPLAY_UNIT}</span>
                  </div>
                </div>
                <p className="text-[11px] text-[#6B6080]">
                  Contoh: 1 box daging = 12 pcs, 1 box air minum = 24 pcs.
                </p>
              </div>
            </div>
          )}

          {/* Nomor Batch & Harga Beli / Satuan Masuk */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="stock-in-batch"
                className="block text-xs font-medium text-[#1F1633] mb-1"
              >
                Nomor Batch <span className="font-normal text-[#6B6080]">(opsional)</span>
              </label>
              <input
                id="stock-in-batch"
                type="text"
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                placeholder="Contoh: B26-01"
                className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="stock-in-cost"
                  className="block text-xs font-medium text-[#1F1633] whitespace-nowrap"
                >
                  Harga Beli / {entryUnit}
                </label>
                {!isKarung &&
                  rawCostPrice > 0 &&
                  factor > 0 &&
                  isDifferentUnit &&
                  costPerBaseUnit !== undefined && (
                    <span className="text-[11px] text-[#6D28D9] font-medium tabular-nums truncate">
                      ≈ Rp {costPerBaseUnit.toLocaleString('id-ID')} / {DISPLAY_UNIT}
                    </span>
                  )}
              </div>
              <div className="flex items-center rounded-xl bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 overflow-hidden">
                <span className="px-2.5 py-1.5 text-xs font-semibold text-[#6B6080] bg-[#F8F7FC] border-r border-[#E9E4F5] shrink-0">
                  Rp
                </span>
                <input
                  id="stock-in-cost"
                  type="text"
                  inputMode="numeric"
                  value={costPriceInput}
                  onChange={(e) => setCostPriceInput(formatThousandsID(e.target.value))}
                  placeholder="0"
                  className="flex-1 min-w-0 px-3 py-1.5 text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Catatan / Supplier */}
          <div>
            <label
              htmlFor="stock-in-note"
              className="block text-xs font-medium text-[#1F1633] mb-1"
            >
              Catatan / Supplier <span className="font-normal text-[#6B6080]">(opsional)</span>
            </label>
            <input
              id="stock-in-note"
              type="text"
              value={note}
              onChange={(e) => handleTitleCaseChange(e, setNote)}
              placeholder="Contoh: Restok dari Supplier Maju Jaya"
              className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
            />
          </div>

          {/* Strip Ringkasan Ungu Lembut */}
          <div className="bg-[#F3E8FF] border border-[#E9D5FF] rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm">
            {isKarung ? (
              <>
                <span className="font-medium text-[#5B21B6] whitespace-nowrap">
                  Total masuk (3 ukuran)
                </span>
                <div className="flex items-center gap-1.5 tabular-nums min-w-0">
                  {totalSplitPcs > 0 && (
                    <span className="text-[11px] font-medium text-[#5B21B6] truncate">
                      ({splitSummaryParts.join(', ')})
                    </span>
                  )}
                  <span className="font-extrabold text-[#2E1065] whitespace-nowrap">
                    {totalSplitPcs} {DISPLAY_UNIT}
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="font-medium text-[#5B21B6]">Total stok setelah restok</span>
                <div className="flex items-center gap-1.5 tabular-nums">
                  {isDifferentUnit && addedBaseQty > 0 && (
                    <span className="text-[11px] font-medium text-[#5B21B6]">
                      (+{addedBaseQty} {DISPLAY_UNIT})
                    </span>
                  )}
                  <span className="font-extrabold text-[#2E1065]">
                    {nextStock} {DISPLAY_UNIT}
                  </span>
                </div>
              </>
            )}
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs font-semibold text-[#BE123C]">
              {errorMessage}
            </p>
          )}

          {/* Footer */}
          <div className="pt-1 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-[#E9E4F5] text-sm font-semibold text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#C4B5FD] disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors shadow-sm"
            >
              Simpan Stok Masuk
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
