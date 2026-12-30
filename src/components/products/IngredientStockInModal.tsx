import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  formatUnitCost,
  INGREDIENT_GROUPS,
  recordIngredientIn,
  type Ingredient,
  type IngredientGroup,
  type IngredientUnit,
} from '../../utils/ingredientService';
import { handleTitleCaseChange } from '../../utils/textFormat';

export interface IngredientStockInSavedPayload {
  ingredient: Ingredient;
  addedQty: number;
  isNew: boolean;
}

export interface IngredientStockInModalProps {
  open: boolean;
  ingredients: Ingredient[];
  initialIngredientId?: string | null;
  onClose: () => void;
  onSaved: (payload: IngredientStockInSavedPayload) => void;
}

type ModalMode = 'new' | 'restock';

const UNIT_OPTIONS: readonly IngredientUnit[] = ['gram', 'ml', 'pcs'];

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

export function IngredientStockInModal({
  open,
  ingredients,
  initialIngredientId,
  onClose,
  onSaved,
}: IngredientStockInModalProps) {
  const { user } = useAuth();
  const isSupervisor = user?.role === 'supervisor';
  const hasIngredients = ingredients.length > 0;

  const [mode, setMode] = useState<ModalMode>(() =>
    hasIngredients ? 'restock' : 'new',
  );

  // Mode Bahan Baru
  const [name, setName] = useState('');
  const [group, setGroup] = useState<IngredientGroup>(INGREDIENT_GROUPS[0]);
  const [unit, setUnit] = useState<IngredientUnit>('gram');

  // Mode Restok Lama
  const [selectedIngredientId, setSelectedIngredientId] = useState('');

  // State Bersama
  const [qtyText, setQtyText] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [totalCostText, setTotalCostText] = useState('');
  const [totalCostTouched, setTotalCostTouched] = useState(false);
  const [note, setNote] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resetFormFields = (targetMode: ModalMode, preselectId?: string | null) => {
    setName('');
    setGroup(INGREDIENT_GROUPS[0]);
    setUnit('gram');
    setQtyText('');
    setExpiryDate('');
    setTotalCostText('');
    setTotalCostTouched(false);
    setNote('');
    setSubmitError(null);

    if (targetMode === 'restock' && ingredients.length > 0) {
      const matched = preselectId
        ? ingredients.find((item) => item.id === preselectId)
        : undefined;
      setSelectedIngredientId(matched?.id ?? ingredients[0].id);
    } else {
      setSelectedIngredientId('');
    }
  };

  useEffect(() => {
    if (!open) return;
    const hasInitial = Boolean(
      initialIngredientId &&
        ingredients.some((item) => item.id === initialIngredientId),
    );
    const defaultMode: ModalMode = hasInitial
      ? 'restock'
      : ingredients.length === 0
        ? 'new'
        : 'restock';
    setMode(defaultMode);
    resetFormFields(defaultMode, hasInitial ? initialIngredientId : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialIngredientId]);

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
    if (nextMode === 'restock' && !hasIngredients) return;
    if (nextMode === mode) return;
    setMode(nextMode);
    resetFormFields(nextMode, null);
  };

  const selectedIngredient = useMemo(
    () => ingredients.find((item) => item.id === selectedIngredientId) ?? null,
    [ingredients, selectedIngredientId],
  );

  const qty = parseDigits(qtyText);
  const totalCost = parseDigits(totalCostText);
  const isTotalCostInvalid = totalCost <= 0;
  const showTotalCostError = totalCostTouched && isTotalCostInvalid;

  const isDuplicateName = useMemo(() => {
    if (mode !== 'new') return false;
    const normalized = name.trim().toLowerCase();
    if (!normalized) return false;
    return ingredients.some(
      (item) => item.name.trim().toLowerCase() === normalized,
    );
  }, [mode, name, ingredients]);

  const canSubmit = useMemo(() => {
    if (qty < 1 || isTotalCostInvalid) return false;
    if (mode === 'new') {
      return name.trim() !== '' && !isDuplicateName;
    }
    return selectedIngredient !== null;
  }, [qty, isTotalCostInvalid, mode, name, isDuplicateName, selectedIngredient]);

  const handleQtyChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      setQtyText('');
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    setQtyText(parsed > 0 ? String(parsed) : '');
  };

  const handleTotalCostChange = (raw: string) => {
    const num = parseDigits(raw);
    setTotalCostText(formatThousands(num));
  };

  const handleSubmit = () => {
    if (totalCost <= 0) {
      setTotalCostTouched(true);
      return;
    }
    if (!canSubmit) return;
    setSubmitError(null);

    const actorName = user?.displayLabel ?? user?.name ?? 'Kasir';
    const validTotalCost = totalCost;
    const trimmedExpiry = expiryDate.trim() || undefined;
    const trimmedNote = note.trim() || undefined;

    try {
      if (mode === 'new') {
        const result = recordIngredientIn({
          mode: 'new',
          name: name.trim(),
          group,
          unit,
          qty,
          expiredAt: trimmedExpiry,
          totalCost: validTotalCost,
          note: trimmedNote,
          actorName,
        });
        onSaved({
          ingredient: result.ingredient,
          addedQty: qty,
          isNew: true,
        });
      } else if (selectedIngredient) {
        const result = recordIngredientIn({
          mode: 'restock',
          ingredientId: selectedIngredient.id,
          qty,
          expiredAt: trimmedExpiry,
          totalCost: validTotalCost,
          note: trimmedNote,
          actorName,
        });
        onSaved({
          ingredient: result.ingredient,
          addedQty: qty,
          isNew: false,
        });
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal menyimpan bahan masuk.',
      );
    }
  };

  if (!open) return null;

  const activeUnit: IngredientUnit =
    mode === 'new' ? unit : selectedIngredient?.unit ?? 'gram';

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingredient-stock-in-title"
      onClick={onClose}
    >
      <div
        className="max-w-[500px] w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] shadow-2xl bg-white border border-[#E9E4F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 border-b border-[#E9E4F5] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="ingredient-stock-in-title"
              className="text-lg font-bold text-[#1F1633] tracking-tight"
            >
              Bahan Masuk Dapur
            </h2>
            <p className="text-xs text-[#6B6080] mt-0.5 leading-relaxed">
              Catat bahan masakan &amp; minuman yang sudah dicek sesuai invoice.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal bahan masuk"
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
              Bahan Baru
            </button>
            <button
              type="button"
              disabled={!hasIngredients}
              title={!hasIngredients ? 'Belum ada data bahan' : undefined}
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
              {/* 1. Nama Bahan */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Nama Bahan <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    handleTitleCaseChange(e, setName);
                    setSubmitError(null);
                  }}
                  placeholder="Contoh: Daging Patty Sapi"
                  className={`w-full h-10 px-3.5 rounded-xl border text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:ring-2 transition-colors ${
                    isDuplicateName
                      ? 'border-[#E11D48] bg-[#FFF1F2]/60 focus:border-[#E11D48] focus:ring-[#E11D48]/15'
                      : 'border-[#E9E4F5] bg-[#F8F7FC] focus:border-[#6D28D9] focus:ring-[#6D28D9]/15'
                  }`}
                />
                {isDuplicateName && (
                  <p className="mt-1 text-[11px] font-medium text-[#BE123C]">
                    Nama bahan ini sudah ada. Gunakan tab Restok Lama untuk menambah stok.
                  </p>
                )}
              </div>

              {/* 2. Kelompok & Satuan Dasar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Kelompok <span className="text-[#BE123C]">*</span>
                  </label>
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value as IngredientGroup)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                  >
                    {INGREDIENT_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Satuan Dasar <span className="text-[#BE123C]">*</span>
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 h-10 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5]">
                    {UNIT_OPTIONS.map((u) => {
                      const active = unit === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setUnit(u)}
                          className={`rounded-lg text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#6D28D9] text-white shadow-sm'
                              : 'text-[#6B6080] hover:text-[#1F1633]'
                          }`}
                        >
                          {u}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Jumlah Masuk & Tanggal Expired */}
              <div className="space-y-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                      Jumlah Masuk <span className="text-[#BE123C]">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={qtyText}
                        onChange={(e) => handleQtyChange(e.target.value)}
                        placeholder={unit === 'pcs' ? 'Contoh: 20' : 'Contoh: 1000'}
                        className="w-full h-10 pl-3.5 pr-14 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                      />
                      <span className="absolute right-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                        {unit}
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
                <p className="text-[11px] text-[#6B6080]">
                  Konversi fisik dulu sebelum input (misal: 1 kg → 1000 gram, 1 L → 1000 ml).
                </p>
              </div>

              {/* 4. Total Harga Beli */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-[#1F1633]">
                    Total Harga Beli <span className="text-[#BE123C]">*</span>
                  </label>
                  {qty > 0 && totalCost > 0 && (
                    <span className="text-[11px] font-semibold text-[#6D28D9] tabular-nums">
                      ≈ {formatUnitCost(totalCost / qty, activeUnit)}
                    </span>
                  )}
                </div>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-required="true"
                    value={totalCostText}
                    onChange={(e) => {
                      handleTotalCostChange(e.target.value);
                      setTotalCostTouched(true);
                    }}
                    onBlur={() => setTotalCostTouched(true)}
                    placeholder="Contoh: 120.000"
                    className={`w-full h-10 pl-9 pr-3 rounded-xl border text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:ring-2 transition-colors ${
                      showTotalCostError
                        ? 'border-[#BE123C] bg-[#FFF1F2]/60 focus:border-[#BE123C] focus:ring-[#BE123C]/20'
                        : 'border-[#E9E4F5] bg-[#F8F7FC] focus:border-[#6D28D9] focus:ring-[#6D28D9]/15'
                    }`}
                  />
                </div>
                {showTotalCostError && (
                  <p className="text-[11px] text-[#BE123C] mt-1">
                    Total harga beli wajib diisi (lebih dari Rp 0).
                  </p>
                )}
                <p className="mt-1 text-[11px] text-[#6B6080]">
                  Ketik total harga sesuai invoice. Modal per unit dihitung otomatis oleh sistem.
                </p>
              </div>

              {/* 5. Catatan / Supplier */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Catatan / Supplier{' '}
                  <span className="text-[#6B6080] font-normal">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => handleTitleCaseChange(e, setNote)}
                  placeholder="Contoh: Pasar / Supplier Maju Jaya"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                />
              </div>
            </>
          ) : (
            <>
              {/* 1. Pilih Bahan */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Pilih Bahan <span className="text-[#BE123C]">*</span>
                </label>
                <select
                  value={selectedIngredientId}
                  onChange={(e) => {
                    setSelectedIngredientId(e.target.value);
                    setSubmitError(null);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                >
                  {ingredients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} • Stok: {item.stock.toLocaleString('id-ID')} {item.unit}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Strip Info Ringkas */}
              {selectedIngredient && (
                <div
                  className={`bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl px-3.5 py-2.5 text-xs grid ${
                    isSupervisor ? 'grid-cols-3' : 'grid-cols-2'
                  } gap-2 tabular-nums`}
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-[#6B6080] uppercase">
                      Kelompok
                    </p>
                    <p className="font-semibold text-[#1F1633] truncate mt-0.5">
                      {selectedIngredient.group}
                    </p>
                  </div>
                  <div className={isSupervisor ? '' : 'text-right'}>
                    <p className="text-[10px] font-medium text-[#6B6080] uppercase">
                      Stok Saat Ini
                    </p>
                    <p className="font-bold text-[#1F1633] mt-0.5">
                      {selectedIngredient.stock.toLocaleString('id-ID')}{' '}
                      {selectedIngredient.unit}
                    </p>
                  </div>
                  {isSupervisor && (
                    <div className="text-right min-w-0">
                      <p className="text-[10px] font-medium text-[#6B6080] uppercase">
                        Modal
                      </p>
                      <p className="font-bold text-[#1F1633] truncate mt-0.5">
                        {selectedIngredient.unitCost && selectedIngredient.unitCost > 0
                          ? formatUnitCost(
                              selectedIngredient.unitCost,
                              selectedIngredient.unit,
                            )
                          : '-'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 3. Jumlah Masuk & Tanggal Expired */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                    Jumlah Masuk <span className="text-[#BE123C]">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={qtyText}
                      onChange={(e) => handleQtyChange(e.target.value)}
                      placeholder={activeUnit === 'pcs' ? 'Contoh: 20' : 'Contoh: 1000'}
                      className="w-full h-10 pl-3.5 pr-14 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                    />
                    <span className="absolute right-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                      {activeUnit}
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

              {/* 4. Total Harga Beli */}
              {selectedIngredient && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-[#1F1633]">
                      Total Harga Beli <span className="text-[#BE123C]">*</span>
                    </label>
                    {qty > 0 && totalCost > 0 && (
                      <span className="text-[11px] font-semibold text-[#6D28D9] tabular-nums">
                        ≈ {formatUnitCost(totalCost / qty, activeUnit)}
                      </span>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-required="true"
                      value={totalCostText}
                      onChange={(e) => {
                        handleTotalCostChange(e.target.value);
                        setTotalCostTouched(true);
                      }}
                      onBlur={() => setTotalCostTouched(true)}
                      placeholder="Contoh: 120.000"
                      className={`w-full h-10 pl-9 pr-3 rounded-xl border text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:ring-2 transition-colors ${
                        showTotalCostError
                          ? 'border-[#BE123C] bg-[#FFF1F2]/60 focus:border-[#BE123C] focus:ring-[#BE123C]/20'
                          : 'border-[#E9E4F5] bg-[#F8F7FC] focus:border-[#6D28D9] focus:ring-[#6D28D9]/15'
                      }`}
                    />
                  </div>
                  {showTotalCostError && (
                    <p className="text-[11px] text-[#BE123C] mt-1">
                      Total harga beli wajib diisi (lebih dari Rp 0).
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-[#6B6080]">
                    Ketik total harga sesuai invoice. Modal per unit dihitung otomatis oleh sistem. Modal rata-rata otomatis diperbarui.
                  </p>
                </div>
              )}

              {/* 5. Catatan / Supplier */}
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                  Catatan / Supplier{' '}
                  <span className="text-[#6B6080] font-normal">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => handleTitleCaseChange(e, setNote)}
                  placeholder="Contoh: Pasar / Supplier Maju Jaya"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                />
              </div>

              {/* 6. Strip Ringkasan Ungu */}
              {selectedIngredient && (
                <div className="bg-[#F3E8FF] text-[#5B21B6] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold tabular-nums">
                  <span>Total stok setelah masuk</span>
                  <span className="text-sm font-bold text-[#2E1065]">
                    {(selectedIngredient.stock + qty).toLocaleString('id-ID')}{' '}
                    {selectedIngredient.unit}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[#E9E4F5] bg-[#F8F7FC]/60 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-[#1F1633] text-xs sm:text-sm font-semibold transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="h-10 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
          >
            Simpan Bahan Masuk
          </button>
        </div>
      </div>
    </div>
  );
}
