import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Package,
  RotateCcw,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import type { Product } from '../../types/pos';
import { formatRupiah } from '../../utils/currencyUtils';
import {
  getIngredients,
  recordIngredientOpname,
  type Ingredient,
} from '../../utils/ingredientService';
import {
  recordStockOpname,
  type StockOpnameEntry,
} from '../../utils/stockService';

type OpnameScope = 'retail' | 'ingredients';

interface StockOpnameModalProps {
  open: boolean;
  retailProducts: Product[];
  actorName: string;
  onClose: () => void;
  onSaved: (summaryMessage: string) => void;
}

export function StockOpnameModal({
  open,
  retailProducts,
  actorName,
  onClose,
  onSaved,
}: StockOpnameModalProps) {
  const [scope, setScope] = useState<OpnameScope>('retail');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [retailCounts, setRetailCounts] = useState<Record<string, string>>({});
  const [ingredientCounts, setIngredientCounts] = useState<Record<string, string>>({});
  const [generalNote, setGeneralNote] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [lastScanned, setLastScanned] = useState<{
    ok: boolean;
    productId?: string;
    text: string;
  } | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setIngredients(getIngredients());
    setSearchQuery('');
    setCategoryFilter('Semua');
    setOnlyDiff(false);
    setRetailCounts({});
    setIngredientCounts({});
    setGeneralNote('');
    setScanInput('');
    setLastScanned(null);
  }, [open]);

  useEffect(() => {
    if (!open || scope !== 'retail') return;
    const timer = window.setTimeout(() => scanInputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open, scope]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const categories = useMemo(() => {
    if (scope === 'retail') {
      const set = new Set(retailProducts.map((p) => p.category));
      return ['Semua', ...Array.from(set)];
    }
    const set = new Set(ingredients.map((i) => i.group));
    return ['Semua', ...Array.from(set)];
  }, [scope, retailProducts, ingredients]);

  const retailSummary = useMemo(() => {
    let adjustedCount = 0;
    let totalDiffQty = 0;
    let totalDiffValue = 0;

    for (const p of retailProducts) {
      const raw = retailCounts[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) continue;
      const diff = Math.round((parsed - p.stock) * 100) / 100;
      if (diff !== 0) {
        adjustedCount += 1;
        totalDiffQty += diff;
        totalDiffValue += Math.round(diff * (p.costPrice ?? 0));
      }
    }

    return { adjustedCount, totalDiffQty, totalDiffValue };
  }, [retailProducts, retailCounts]);

  const ingredientSummary = useMemo(() => {
    let adjustedCount = 0;
    let totalDiffQty = 0;
    let totalDiffValue = 0;

    for (const ing of ingredients) {
      const raw = ingredientCounts[ing.id];
      if (raw === undefined || raw.trim() === '') continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) continue;
      const diff = Math.round((parsed - ing.stock) * 100) / 100;
      if (diff !== 0) {
        adjustedCount += 1;
        totalDiffQty += diff;
        totalDiffValue += Math.round(diff * (ing.unitCost ?? 0));
      }
    }

    return { adjustedCount, totalDiffQty, totalDiffValue };
  }, [ingredients, ingredientCounts]);

  const totalAdjustedAll = retailSummary.adjustedCount + ingredientSummary.adjustedCount;
  const totalValueAll = retailSummary.totalDiffValue + ingredientSummary.totalDiffValue;

  const filteredRetail = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return retailProducts.filter((p) => {
      if (categoryFilter !== 'Semua' && p.category !== categoryFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) {
        return false;
      }
      if (onlyDiff) {
        const raw = retailCounts[p.id];
        if (raw === undefined || raw.trim() === '') return false;
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed === p.stock) return false;
      }
      return true;
    });
  }, [retailProducts, categoryFilter, searchQuery, onlyDiff, retailCounts]);

  const filteredIngredients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients.filter((ing) => {
      if (categoryFilter !== 'Semua' && ing.group !== categoryFilter) return false;
      if (q && !ing.name.toLowerCase().includes(q)) return false;
      if (onlyDiff) {
        const raw = ingredientCounts[ing.id];
        if (raw === undefined || raw.trim() === '') return false;
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed === ing.stock) return false;
      }
      return true;
    });
  }, [ingredients, categoryFilter, searchQuery, onlyDiff, ingredientCounts]);

  if (!open) return null;

  const handleScopeChange = (next: OpnameScope) => {
    setScope(next);
    setCategoryFilter('Semua');
    setSearchQuery('');
  };

  const handleResetInputs = () => {
    if (scope === 'retail') {
      setRetailCounts({});
      setLastScanned(null);
    } else {
      setIngredientCounts({});
    }
  };

  const handleScanKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const code = scanInput.trim();
    if (!code) return;

    const codeLower = code.toLowerCase();
    const matched =
      retailProducts.find((p) => p.sku.trim().toLowerCase() === codeLower) ??
      retailProducts.find((p) => p.name.trim().toLowerCase() === codeLower);

    if (!matched) {
      setLastScanned({
        ok: false,
        text: `SKU "${code}" tidak ditemukan di Produk Retail`,
      });
      setScanInput('');
      return;
    }

    setRetailCounts((prev) => {
      const currentRaw = prev[matched.id];
      const currentVal =
        currentRaw !== undefined && currentRaw.trim() !== '' && Number.isFinite(Number(currentRaw))
          ? Math.max(0, Number(currentRaw))
          : 0;
      const nextVal = currentVal + 1;
      setLastScanned({
        ok: true,
        productId: matched.id,
        text: `${matched.sku} • ${matched.name} → Fisik: ${nextVal} pcs`,
      });
      return { ...prev, [matched.id]: String(nextVal) };
    });

    setScanInput('');
  };

  const handleSubmit = () => {
    const retailEntries: StockOpnameEntry[] = [];
    for (const p of retailProducts) {
      const raw = retailCounts[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) continue;
      if (parsed !== p.stock) {
        retailEntries.push({ productId: p.id, actualStock: parsed });
      }
    }

    const ingEntries: Array<{ ingredientId: string; actualStock: number }> = [];
    for (const ing of ingredients) {
      const raw = ingredientCounts[ing.id];
      if (raw === undefined || raw.trim() === '') continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) continue;
      if (parsed !== ing.stock) {
        ingEntries.push({ ingredientId: ing.id, actualStock: parsed });
      }
    }

    if (retailEntries.length === 0 && ingEntries.length === 0) {
      return;
    }

    const retailRes =
      retailEntries.length > 0
        ? recordStockOpname(retailEntries, actorName, generalNote)
        : { adjustedCount: 0, totalDiffValue: 0 };

    const ingRes =
      ingEntries.length > 0
        ? recordIngredientOpname(ingEntries, actorName, generalNote)
        : { adjustedCount: 0, totalDiffValue: 0 };

    const parts: string[] = [];
    if (retailRes.adjustedCount > 0) {
      parts.push(`${retailRes.adjustedCount} produk retail`);
    }
    if (ingRes.adjustedCount > 0) {
      parts.push(`${ingRes.adjustedCount} bahan dapur`);
    }

    onSaved(`Stok Opname tersimpan: ${parts.join(' & ')} berhasil disesuaikan.`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-opname-title"
      className="fixed inset-0 z-50 bg-[#1F1633]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-5xl max-h-[92dvh] rounded-3xl bg-white border border-[#D8B36A]/45 shadow-[0_28px_72px_-18px_rgba(38,13,78,0.5)] flex flex-col overflow-hidden font-sans">
        {/* Header Mewah */}
        <header className="px-5 py-4 bg-gradient-to-r from-[#260D4E] via-[#34126B] to-[#260D4E] text-white flex items-center justify-between gap-3 shrink-0 border-b border-[#D8B36A]/35">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#D8B36A]/20 border border-[#D8B36A]/55 text-[#F4D996] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="stock-opname-title" className="text-base sm:text-lg font-bold truncate">
                Stok Opname (SO) — Hitung Fisik
              </h2>
              <p className="text-[11.5px] text-[#D8CCF0] truncate">
                Isi jumlah fisik hanya pada item yang dihitung atau berbeda. Sistem otomatis catat
                selisih &amp; nilai HPP.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Stok Opname"
            className="w-9 h-9 rounded-xl text-white/75 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Ringkasan KPI SO */}
        <div className="px-5 pt-4 pb-3 bg-[#F8F7FC] border-b border-[#E9E4F5] flex flex-col gap-3 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-white border border-[#E9E4F5] px-4 py-2.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-[#6B6080]">Item Ada Selisih</p>
                <p className="text-lg font-bold text-[#260D4E] tabular-nums">
                  {totalAdjustedAll}{' '}
                  <span className="text-xs font-medium text-[#6B6080]">item</span>
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F3E8FF] text-[#6D28D9] tabular-nums">
                Retail {retailSummary.adjustedCount} • Dapur {ingredientSummary.adjustedCount}
              </span>
            </div>

            <div className="rounded-2xl bg-white border border-[#E9E4F5] px-4 py-2.5">
              <p className="text-[11px] font-semibold text-[#6B6080]">
                Estimasi Nilai Selisih (HPP)
              </p>
              <p
                className={`text-lg font-bold tabular-nums ${
                  totalValueAll < 0
                    ? 'text-rose-600'
                    : totalValueAll > 0
                      ? 'text-emerald-600'
                      : 'text-[#1F1633]'
                }`}
              >
                {totalValueAll > 0 ? '+' : ''}
                {formatRupiah(totalValueAll)}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E9E4F5] px-4 py-2.5 flex items-center gap-2">
              <input
                type="text"
                value={generalNote}
                onChange={(e) => setGeneralNote(e.target.value)}
                placeholder="Catatan SO (opsional, mis. SO Shift Malam)"
                maxLength={100}
                className="w-full bg-transparent text-xs sm:text-sm text-[#1F1633] placeholder:text-[#6B6080]/75 focus:outline-none"
              />
            </div>
          </div>

          {/* Switcher Retail vs Bahan Dapur + Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E9E4F5]">
              <button
                type="button"
                onClick={() => handleScopeChange('retail')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  scope === 'retail'
                    ? 'bg-[#6D28D9] text-white shadow-xs'
                    : 'text-[#6B6080] hover:text-[#1F1633]'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Produk Retail ({retailProducts.length})</span>
              </button>
              <button
                type="button"
                onClick={() => handleScopeChange('ingredients')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  scope === 'ingredients'
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'text-[#6B6080] hover:text-[#1F1633]'
                }`}
              >
                <ChefHat className="w-3.5 h-3.5" />
                <span>Bahan Dapur ({ingredients.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B6080] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / SKU..."
                  className="h-9 w-48 sm:w-56 pl-8 pr-3 rounded-xl bg-white border border-[#E9E4F5] text-xs text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter kategori"
                className="h-9 px-3 rounded-xl bg-white border border-[#E9E4F5] text-xs font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white border border-[#E9E4F5] text-xs font-medium text-[#1F1633] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyDiff}
                  onChange={(e) => setOnlyDiff(e.target.checked)}
                  className="accent-[#6D28D9] rounded"
                />
                <span>Hanya Selisih</span>
              </label>

              <button
                type="button"
                onClick={handleResetInputs}
                title="Reset input tab ini"
                className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl bg-white border border-[#E9E4F5] text-xs font-semibold text-[#6B6080] hover:text-[#6D28D9] hover:border-[#6D28D9]/40 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Scan Bar Khusus SO Retail (+1 per Scan) */}
          {scope === 'retail' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex-1 min-w-[240px] flex items-center gap-2.5 h-10 px-3.5 rounded-xl bg-white border-2 border-[#6D28D9]/45 focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 transition-all">
                <ScanBarcode className="w-4 h-4 text-[#6D28D9] shrink-0" />
                <input
                  ref={scanInputRef}
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyDown={handleScanKeyDown}
                  placeholder="Scan barcode / ketik SKU lalu Enter (tiap scan +1 stok fisik)..."
                  aria-label="Scan barcode stok opname retail"
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-medium text-[#1F1633] placeholder:text-[#6B6080]/80 focus:outline-none"
                />
                <span className="px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-[10.5px] font-bold shrink-0">
                  +1 / Scan
                </span>
              </div>

              {lastScanned && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border max-w-full truncate ${
                    lastScanned.ok
                      ? 'bg-[#ECFDF5] border-[#10B981]/40 text-[#047857]'
                      : 'bg-[#FFF1F2] border-[#F43F5E]/40 text-[#BE123C]'
                  }`}
                >
                  {lastScanned.text}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tabel Input Stok Fisik */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {scope === 'retail' ? (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-[#6B6080]">
                  <th className="py-2.5 px-4">Produk Retail</th>
                  <th className="py-2.5 px-4 text-right">Stok Sistem</th>
                  <th className="py-2.5 px-4 text-center w-40">Stok Fisik (PCS)</th>
                  <th className="py-2.5 px-4 text-right">Selisih</th>
                  <th className="py-2.5 px-4 text-right">Nilai HPP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredRetail.map((product) => {
                  const raw = retailCounts[product.id] ?? '';
                  const hasInput = raw.trim() !== '';
                  const parsed = hasInput ? Number(raw) : product.stock;
                  const diff =
                    hasInput && Number.isFinite(parsed)
                      ? Math.round((parsed - product.stock) * 100) / 100
                      : 0;
                  const diffValue = Math.round(diff * (product.costPrice ?? 0));

                  const isJustScanned = lastScanned?.ok && lastScanned.productId === product.id;

                  return (
                    <tr
                      key={product.id}
                      className={
                        isJustScanned
                          ? 'bg-[#ECFDF5] transition-colors'
                          : diff !== 0
                            ? 'bg-[#FEFCE8]/60 hover:bg-[#FEF9C3]/50 transition-colors'
                            : 'hover:bg-[#F8F7FC]/80 transition-colors'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#1F1633] leading-snug">{product.name}</p>
                        <p className="text-[11px] text-[#6B6080] font-mono">
                          {product.sku} • {product.category}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                        {product.stock} pcs
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={raw}
                          placeholder={String(product.stock)}
                          onChange={(e) =>
                            setRetailCounts((prev) => ({
                              ...prev,
                              [product.id]: e.target.value,
                            }))
                          }
                          aria-label={`Stok fisik ${product.name}`}
                          className="w-28 h-9 px-3 rounded-xl border border-[#E9E4F5] bg-white text-center text-sm font-bold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap tabular-nums">
                        {diff === 0 ? (
                          <span className="text-xs font-medium text-[#6B6080]">Sesuai</span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              diff > 0
                                ? 'bg-[#D1FAE5] text-[#047857]'
                                : 'bg-[#FFE4E6] text-[#BE123C]'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff} pcs
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right text-xs font-bold tabular-nums whitespace-nowrap ${
                          diffValue < 0
                            ? 'text-rose-600'
                            : diffValue > 0
                              ? 'text-emerald-600'
                              : 'text-[#6B6080]'
                        }`}
                      >
                        {diffValue === 0
                          ? '-'
                          : `${diffValue > 0 ? '+' : ''}${formatRupiah(diffValue)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-[#6B6080]">
                  <th className="py-2.5 px-4">Bahan Dapur</th>
                  <th className="py-2.5 px-4 text-right">Stok Sistem</th>
                  <th className="py-2.5 px-4 text-center w-44">Stok Fisik</th>
                  <th className="py-2.5 px-4 text-right">Selisih</th>
                  <th className="py-2.5 px-4 text-right">Nilai HPP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredIngredients.map((ing) => {
                  const raw = ingredientCounts[ing.id] ?? '';
                  const hasInput = raw.trim() !== '';
                  const parsed = hasInput ? Number(raw) : ing.stock;
                  const diff =
                    hasInput && Number.isFinite(parsed)
                      ? Math.round((parsed - ing.stock) * 100) / 100
                      : 0;
                  const diffValue = Math.round(diff * (ing.unitCost ?? 0));

                  return (
                    <tr
                      key={ing.id}
                      className={
                        diff !== 0
                          ? 'bg-[#FEFCE8]/60 hover:bg-[#FEF9C3]/50 transition-colors'
                          : 'hover:bg-[#F8F7FC]/80 transition-colors'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#1F1633] leading-snug">{ing.name}</p>
                        <p className="text-[11px] text-[#6B6080]">{ing.group}</p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                        {ing.stock.toLocaleString('id-ID')} {ing.unit}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={raw}
                            placeholder={String(ing.stock)}
                            onChange={(e) =>
                              setIngredientCounts((prev) => ({
                                ...prev,
                                [ing.id]: e.target.value,
                              }))
                            }
                            aria-label={`Stok fisik ${ing.name}`}
                            className="w-28 h-9 px-3 rounded-xl border border-[#E9E4F5] bg-white text-center text-sm font-bold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15"
                          />
                          <span className="text-xs font-medium text-[#6B6080]">{ing.unit}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap tabular-nums">
                        {diff === 0 ? (
                          <span className="text-xs font-medium text-[#6B6080]">Sesuai</span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              diff > 0
                                ? 'bg-[#D1FAE5] text-[#047857]'
                                : 'bg-[#FFE4E6] text-[#BE123C]'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff} {ing.unit}
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right text-xs font-bold tabular-nums whitespace-nowrap ${
                          diffValue < 0
                            ? 'text-rose-600'
                            : diffValue > 0
                              ? 'text-emerald-600'
                              : 'text-[#6B6080]'
                        }`}
                      >
                        {diffValue === 0
                          ? '-'
                          : `${diffValue > 0 ? '+' : ''}${formatRupiah(diffValue)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer Aksi */}
        <footer className="px-5 py-3.5 bg-white border-t border-[#E9E4F5] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-[#6B6080]">
            Dicatat oleh: <strong className="text-[#1F1633]">{actorName}</strong> • Riwayat
            otomatis masuk tab <strong>Riwayat Mutasi (Opname)</strong>
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-sm font-semibold text-[#6B6080] transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={totalAdjustedAll === 0}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-45 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Simpan Hasil SO ({totalAdjustedAll})</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
