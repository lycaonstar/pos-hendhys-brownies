import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Minus,
  Package,
  Plus,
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

const SO_DRAFT_STORAGE_KEY = 'hb_stock_opname_draft';

interface StockOpnameDraft {
  scope: OpnameScope;
  retailCounts: Record<string, number>;
  ingredientCounts: Record<string, number>;
  generalNote: string;
  updatedAt: string;
}

function loadDraft(): StockOpnameDraft | null {
  try {
    const raw = window.localStorage.getItem(SO_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StockOpnameDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      scope: parsed.scope === 'ingredients' ? 'ingredients' : 'retail',
      retailCounts:
        parsed.retailCounts && typeof parsed.retailCounts === 'object'
          ? parsed.retailCounts
          : {},
      ingredientCounts:
        parsed.ingredientCounts && typeof parsed.ingredientCounts === 'object'
          ? parsed.ingredientCounts
          : {},
      generalNote: typeof parsed.generalNote === 'string' ? parsed.generalNote : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

function saveDraft(draft: StockOpnameDraft): void {
  try {
    window.localStorage.setItem(SO_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan error kuota localStorage
  }
}

function parseNumericInput(raw: string, allowDecimal: boolean): number {
  const cleaned = allowDecimal
    ? raw.replace(/,/g, '.').replace(/[^0-9.]/g, '')
    : raw.replace(/[^0-9]/g, '');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return allowDecimal ? Math.round(num * 100) / 100 : Math.floor(num);
}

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
  const [retailCounts, setRetailCounts] = useState<Record<string, number>>({});
  const [ingredientCounts, setIngredientCounts] = useState<Record<string, number>>({});
  const [generalNote, setGeneralNote] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [lastScanned, setLastScanned] = useState<{
    ok: boolean;
    productId?: string;
    text: string;
  } | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [hasLoadedDraft, setHasLoadedDraft] = useState(false);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedRef = useRef(false);

  // Muat bahan dapur & pulihkan draf SO saat modal dibuka
  useEffect(() => {
    if (!open) {
      hydratedRef.current = false;
      setShowLeaveConfirm(false);
      return;
    }

    setIngredients(getIngredients());
    setSearchQuery('');
    setCategoryFilter('Semua');
    setOnlyDiff(false);
    setScanInput('');
    setLastScanned(null);
    setShowLeaveConfirm(false);

    const existingDraft = loadDraft();
    if (existingDraft) {
      setScope(existingDraft.scope);
      setRetailCounts(existingDraft.retailCounts);
      setIngredientCounts(existingDraft.ingredientCounts);
      setGeneralNote(existingDraft.generalNote);
      const hasAnyCount =
        Object.values(existingDraft.retailCounts).some((v) => v > 0) ||
        Object.values(existingDraft.ingredientCounts).some((v) => v > 0) ||
        existingDraft.generalNote.trim().length > 0;
      setHasLoadedDraft(hasAnyCount);
    } else {
      setScope('retail');
      setRetailCounts({});
      setIngredientCounts({});
      setGeneralNote('');
      setHasLoadedDraft(false);
    }

    hydratedRef.current = true;
  }, [open]);

  // Simpan draf otomatis setiap ada perubahan hitungan atau catatan
  useEffect(() => {
    if (!open || !hydratedRef.current) return;
    saveDraft({
      scope,
      retailCounts,
      ingredientCounts,
      generalNote,
      updatedAt: new Date().toISOString(),
    });
  }, [open, scope, retailCounts, ingredientCounts, generalNote]);

  // Fokus otomatis ke kotak Scan Barcode saat di tab Retail
  useEffect(() => {
    if (!open || scope !== 'retail' || showLeaveConfirm) return;
    const timer = window.setTimeout(() => scanInputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open, scope, showLeaveConfirm]);

  // Tombol Escape memunculkan konfirmasi keluar (tidak langsung menutup!)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowLeaveConfirm(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const categories = useMemo(() => {
    if (scope === 'retail') {
      const set = new Set(retailProducts.map((p) => p.category));
      return ['Semua', ...Array.from(set)];
    }
    const set = new Set(ingredients.map((i) => i.group));
    return ['Semua', ...Array.from(set)];
  }, [scope, retailProducts, ingredients]);

  // Hitungan blind SO: semua item dimulai dari fisik 0, sehingga HPP langsung tampil total kerugian awal
  const retailSummary = useMemo(() => {
    let diffCount = 0;
    let countedItems = 0;
    let totalDiffValue = 0;

    for (const p of retailProducts) {
      const actual = retailCounts[p.id] ?? 0;
      if (actual > 0) countedItems += 1;
      const diff = Math.round((actual - p.stock) * 100) / 100;
      if (diff !== 0) {
        diffCount += 1;
        totalDiffValue += Math.round(diff * (p.costPrice ?? 0));
      }
    }

    return { diffCount, countedItems, totalDiffValue };
  }, [retailProducts, retailCounts]);

  const ingredientSummary = useMemo(() => {
    let diffCount = 0;
    let countedItems = 0;
    let totalDiffValue = 0;

    for (const ing of ingredients) {
      const actual = ingredientCounts[ing.id] ?? 0;
      if (actual > 0) countedItems += 1;
      const diff = Math.round((actual - ing.stock) * 100) / 100;
      if (diff !== 0) {
        diffCount += 1;
        totalDiffValue += Math.round(diff * (ing.unitCost ?? 0));
      }
    }

    return { diffCount, countedItems, totalDiffValue };
  }, [ingredients, ingredientCounts]);

  const activeSummary = scope === 'retail' ? retailSummary : ingredientSummary;
  const activeTotalItems = scope === 'retail' ? retailProducts.length : ingredients.length;

  const filteredRetail = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return retailProducts.filter((p) => {
      if (categoryFilter !== 'Semua' && p.category !== categoryFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) {
        return false;
      }
      if (onlyDiff) {
        const actual = retailCounts[p.id] ?? 0;
        if (actual === p.stock) return false;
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
        const actual = ingredientCounts[ing.id] ?? 0;
        if (actual === ing.stock) return false;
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

  const adjustRetailCount = (productId: string, delta: number) => {
    setRetailCounts((prev) => {
      const nextVal = Math.max(0, (prev[productId] ?? 0) + delta);
      return { ...prev, [productId]: nextVal };
    });
  };

  const adjustIngredientCount = (ingredientId: string, delta: number) => {
    setIngredientCounts((prev) => {
      const nextVal = Math.max(0, Math.round(((prev[ingredientId] ?? 0) + delta) * 100) / 100);
      return { ...prev, [ingredientId]: nextVal };
    });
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
      const nextVal = Math.max(0, (prev[matched.id] ?? 0) + 1);
      setLastScanned({
        ok: true,
        productId: matched.id,
        text: `${matched.sku} • ${matched.name} → Fisik: ${nextVal} pcs`,
      });
      return { ...prev, [matched.id]: nextVal };
    });

    setScanInput('');
  };

  const handleRequestClose = () => {
    setShowLeaveConfirm(true);
  };

  const handleConfirmLeave = () => {
    setShowLeaveConfirm(false);
    onClose();
  };

  const handleSubmitActiveTab = () => {
    if (scope === 'retail') {
      const entries: StockOpnameEntry[] = retailProducts.map((p) => ({
        productId: p.id,
        actualStock: retailCounts[p.id] ?? 0,
      }));
      const res = recordStockOpname(entries, actorName, generalNote);
      setRetailCounts({});
      saveDraft({
        scope,
        retailCounts: {},
        ingredientCounts,
        generalNote,
        updatedAt: new Date().toISOString(),
      });
      onSaved(
        res.adjustedCount > 0
          ? `SO Produk Retail tersimpan: ${res.adjustedCount} produk disesuaikan.`
          : 'SO Produk Retail selesai: semua stok sudah sesuai sistem.',
      );
      return;
    }

    const ingEntries = ingredients.map((ing) => ({
      ingredientId: ing.id,
      actualStock: ingredientCounts[ing.id] ?? 0,
    }));
    const res = recordIngredientOpname(ingEntries, actorName, generalNote);
    setIngredientCounts({});
    saveDraft({
      scope,
      retailCounts,
      ingredientCounts: {},
      generalNote,
      updatedAt: new Date().toISOString(),
    });
    onSaved(
      res.adjustedCount > 0
        ? `SO Bahan Dapur tersimpan: ${res.adjustedCount} bahan disesuaikan.`
        : 'SO Bahan Dapur selesai: semua stok bahan sudah sesuai sistem.',
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-opname-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleRequestClose();
        }
      }}
      className="fixed inset-0 z-50 bg-[#1F1633]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl max-h-[92dvh] rounded-3xl bg-white border border-[#D8B36A]/45 shadow-[0_28px_72px_-18px_rgba(38,13,78,0.5)] flex flex-col overflow-hidden font-sans"
      >
        {/* Header Mewah */}
        <header className="px-5 py-4 bg-gradient-to-r from-[#260D4E] via-[#34126B] to-[#260D4E] text-white flex items-center justify-between gap-3 shrink-0 border-b border-[#D8B36A]/35">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#D8B36A]/20 border border-[#D8B36A]/55 text-[#F4D996] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="stock-opname-title" className="text-base sm:text-lg font-bold truncate">
                  Stok Opname (SO) — Hitung Fisik
                </h2>
                {hasLoadedDraft && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D8B36A]/25 border border-[#D8B36A]/55 text-[#F4D996] text-[10.5px] font-semibold">
                    Draf Dilanjutkan
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-[#D8CCF0] truncate">
                Semua stok fisik dimulai dari 0 — scan atau hitung fisik sampai selisih HPP
                mendekati Rp 0. Draf otomatis tersimpan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Tutup Stok Opname"
            className="w-9 h-9 rounded-xl text-white/75 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Ringkasan KPI SO */}
        <div className="px-5 pt-4 pb-3 bg-[#F8F7FC] border-b border-[#E9E4F5] flex flex-col gap-3 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-white border border-[#E9E4F5] px-4 py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#6B6080]">
                  Progres Hitung ({scope === 'retail' ? 'Retail' : 'Dapur'})
                </p>
                <p className="text-lg font-bold text-[#260D4E] tabular-nums">
                  {activeSummary.countedItems} / {activeTotalItems}{' '}
                  <span className="text-xs font-medium text-[#6B6080]">terisi</span>
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] tabular-nums shrink-0">
                {activeSummary.diffCount} selisih
              </span>
            </div>

            <div className="rounded-2xl bg-white border border-[#E9E4F5] px-4 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[#6B6080]">
                  Estimasi Nilai Selisih (HPP{' '}
                  {scope === 'retail' ? 'Retail' : 'Bahan Dapur'})
                </p>
              </div>
              <p
                className={`text-lg font-bold tabular-nums ${
                  activeSummary.totalDiffValue < 0
                    ? 'text-rose-600'
                    : activeSummary.totalDiffValue > 0
                      ? 'text-emerald-600'
                      : 'text-emerald-700'
                }`}
              >
                {activeSummary.totalDiffValue > 0 ? '+' : ''}
                {formatRupiah(activeSummary.totalDiffValue)}
              </p>
              <p className="text-[10.5px] text-[#6B6080] tabular-nums mt-0.5 truncate">
                Retail: {formatRupiah(retailSummary.totalDiffValue)} • Dapur:{' '}
                {formatRupiah(ingredientSummary.totalDiffValue)}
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
                title="Reset semua angka tab ini ke 0"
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
                  <th className="py-2.5 px-4 text-center w-48">Stok Fisik (PCS)</th>
                  <th className="py-2.5 px-4 text-right">Selisih</th>
                  <th className="py-2.5 px-4 text-right">Nilai HPP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredRetail.map((product) => {
                  const actual = retailCounts[product.id] ?? 0;
                  const diff = Math.round((actual - product.stock) * 100) / 100;
                  const diffValue = Math.round(diff * (product.costPrice ?? 0));
                  const isJustScanned = lastScanned?.ok && lastScanned.productId === product.id;

                  return (
                    <tr
                      key={product.id}
                      className={
                        isJustScanned
                          ? 'bg-[#ECFDF5] transition-colors'
                          : diff === 0
                            ? 'bg-[#ECFDF5]/40 transition-colors'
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
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              adjustRetailCount(product.id, -1);
                            }}
                            disabled={actual <= 0}
                            aria-label={`Kurangi stok fisik ${product.name}`}
                            className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-35 text-[#1F1633] flex items-center justify-center transition-colors active:scale-95"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={String(actual)}
                            onChange={(e) =>
                              setRetailCounts((prev) => ({
                                ...prev,
                                [product.id]: parseNumericInput(e.target.value, false),
                              }))
                            }
                            aria-label={`Stok fisik ${product.name}`}
                            className="w-20 h-8 px-2 rounded-lg border border-[#E9E4F5] bg-white text-center text-sm font-bold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              adjustRetailCount(product.id, 1);
                            }}
                            aria-label={`Tambah stok fisik ${product.name}`}
                            className="w-8 h-8 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-white flex items-center justify-center transition-colors active:scale-95 shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap tabular-nums">
                        {diff === 0 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#047857] text-xs font-bold">
                            Sesuai
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              diff > 0
                                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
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
                              : 'text-emerald-700'
                        }`}
                      >
                        {diffValue === 0
                          ? 'Rp 0'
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
                  <th className="py-2.5 px-4 text-center w-52">Stok Fisik</th>
                  <th className="py-2.5 px-4 text-right">Selisih</th>
                  <th className="py-2.5 px-4 text-right">Nilai HPP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredIngredients.map((ing) => {
                  const actual = ingredientCounts[ing.id] ?? 0;
                  const diff = Math.round((actual - ing.stock) * 100) / 100;
                  const diffValue = Math.round(diff * (ing.unitCost ?? 0));
                  const step = ing.unit === 'pcs' ? 1 : 50;

                  return (
                    <tr
                      key={ing.id}
                      className={
                        diff === 0
                          ? 'bg-[#ECFDF5]/40 transition-colors'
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
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              adjustIngredientCount(ing.id, -step);
                            }}
                            disabled={actual <= 0}
                            aria-label={`Kurangi stok fisik ${ing.name}`}
                            className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white hover:border-[#059669] hover:text-[#059669] disabled:opacity-35 text-[#1F1633] flex items-center justify-center transition-colors active:scale-95"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={String(actual)}
                            onChange={(e) =>
                              setIngredientCounts((prev) => ({
                                ...prev,
                                [ing.id]: parseNumericInput(e.target.value, ing.unit !== 'pcs'),
                              }))
                            }
                            aria-label={`Stok fisik ${ing.name}`}
                            className="w-24 h-8 px-2 rounded-lg border border-[#E9E4F5] bg-white text-center text-sm font-bold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              adjustIngredientCount(ing.id, step);
                            }}
                            aria-label={`Tambah stok fisik ${ing.name}`}
                            className="w-8 h-8 rounded-lg bg-[#059669] hover:bg-[#047857] text-white flex items-center justify-center transition-colors active:scale-95 shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[11px] font-medium text-[#6B6080] w-9 text-left">
                            {ing.unit}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap tabular-nums">
                        {diff === 0 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#047857] text-xs font-bold">
                            Sesuai
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              diff > 0
                                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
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
                              : 'text-emerald-700'
                        }`}
                      >
                        {diffValue === 0
                          ? 'Rp 0'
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
            Dicatat oleh: <strong className="text-[#1F1633]">{actorName}</strong> • Draf otomatis
            tersimpan saat keluar
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleRequestClose}
              className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-sm font-semibold text-[#6B6080] transition-colors"
            >
              Keluar
            </button>
            <button
              type="button"
              onClick={handleSubmitActiveTab}
              className={`inline-flex items-center gap-2 h-10 px-5 rounded-xl text-white text-sm font-semibold shadow-sm transition-colors ${
                scope === 'retail'
                  ? 'bg-[#6D28D9] hover:bg-[#5B21B6]'
                  : 'bg-[#059669] hover:bg-[#047857]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Simpan SO {scope === 'retail' ? 'Produk Retail' : 'Bahan Dapur'}
              </span>
            </button>
          </div>
        </footer>

        {/* Dialog Konfirmasi Keluar SO */}
        {showLeaveConfirm && (
          <div className="absolute inset-0 z-30 bg-[#1F1633]/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="leave-so-title"
              className="w-full max-w-md rounded-2xl bg-white border border-[#E9E4F5] shadow-2xl p-5 flex flex-col gap-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="leave-so-title" className="text-base font-bold text-[#1F1633]">
                    Yakin meninggalkan SO saat ini?
                  </h3>
                  <p className="text-xs text-[#6B6080] mt-1 leading-relaxed">
                    Jangan khawatir — seluruh data hitungan SO yang sudah Anda masukkan tetap
                    tersimpan otomatis sebagai draf dan bisa dilanjutkan lagi saat membuka Stok
                    Opname.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowLeaveConfirm(false)}
                  className="h-9 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-semibold transition-colors"
                >
                  Lanjut Hitung SO
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLeave}
                  className="h-9 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-xs font-semibold text-[#6B6080] transition-colors"
                >
                  Ya, Keluar (Simpan Draf)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
