import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  formatUnitCost,
  INGREDIENT_GROUPS,
  updateIngredientInfo,
  type Ingredient,
  type IngredientGroup,
  type IngredientUnit,
} from '../../utils/ingredientService';
import { handleTitleCaseChange } from '../../utils/textFormat';

export interface IngredientEditModalProps {
  open: boolean;
  ingredient: Ingredient | null;
  onClose: () => void;
  onSaved: (ingredient: Ingredient) => void;
}

const UNIT_OPTIONS: readonly IngredientUnit[] = ['gram', 'ml', 'pcs'];

function formatTotalCostInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseTotalCostInput(display: string): number {
  const digits = display.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number.parseInt(digits, 10);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function IngredientEditModal({
  open,
  ingredient,
  onClose,
  onSaved,
}: IngredientEditModalProps) {
  const [name, setName] = useState('');
  const [group, setGroup] = useState<IngredientGroup>(INGREDIENT_GROUPS[0]);
  const [unit, setUnit] = useState<IngredientUnit>('gram');
  const [minStockText, setMinStockText] = useState('0');
  const [expiredAt, setExpiredAt] = useState('');
  const [totalCostText, setTotalCostText] = useState('');
  const [isTotalCostDirty, setIsTotalCostDirty] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !ingredient) return;
    setName(ingredient.name);
    setGroup(ingredient.group);
    setUnit(ingredient.unit);
    setMinStockText(String(ingredient.minStock ?? 0));
    setExpiredAt(ingredient.expiredAt ?? '');
    setIsTotalCostDirty(false);
    if (ingredient.stock > 0 && ingredient.unitCost && ingredient.unitCost > 0) {
      const initialTotal = Math.round(ingredient.stock * ingredient.unitCost);
      setTotalCostText(initialTotal.toLocaleString('id-ID'));
    } else {
      setTotalCostText('');
    }
    setSubmitError(null);
  }, [open, ingredient]);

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

  if (!open || !ingredient) return null;

  const isUnitLocked = ingredient.stock > 0;
  const parsedTotal = parseTotalCostInput(totalCostText);
  const canSubmit = name.trim().length > 0;

  const handleMinStockChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    setMinStockText(digits === '' ? '' : String(Number.parseInt(digits, 10)));
  };

  const handleSave = () => {
    if (!canSubmit) return;
    setSubmitError(null);

    try {
      const parsedMinStock = Math.max(
        0,
        Number.parseInt(minStockText.replace(/\D/g, ''), 10) || 0,
      );
      const shouldUpdateUnitCost =
        isTotalCostDirty && ingredient.stock > 0 && parsedTotal > 0;
      const computedUnitCost = shouldUpdateUnitCost
        ? Math.round((parsedTotal / ingredient.stock) * 100) / 100
        : undefined;

      const result = updateIngredientInfo(ingredient.id, {
        name: name.trim(),
        group,
        minStock: parsedMinStock,
        expiredAt: expiredAt.trim() || undefined,
        unit: isUnitLocked ? undefined : unit,
        ...(computedUnitCost !== undefined ? { unitCost: computedUnitCost } : {}),
      });
      onSaved(result.ingredient);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan bahan.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingredient-edit-title"
      onClick={onClose}
    >
      <div
        className="max-w-[460px] w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] shadow-2xl bg-white border border-[#E9E4F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 border-b border-[#E9E4F5] flex items-center justify-between gap-3">
          <h2
            id="ingredient-edit-title"
            className="text-lg font-bold text-[#1F1633] tracking-tight"
          >
            Edit Info Bahan
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal edit bahan"
            className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/70 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-3.5">
          {submitError && (
            <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {submitError}
            </div>
          )}

          {/* Nama Bahan */}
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
              className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
            />
          </div>

          {/* Kelompok */}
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

          {/* Satuan Dasar */}
          <div>
            <span className="block text-xs font-semibold text-[#1F1633] mb-1">
              Satuan Dasar
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 h-10 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5]">
              {UNIT_OPTIONS.map((u) => {
                const active = unit === u;
                return (
                  <button
                    key={u}
                    type="button"
                    disabled={isUnitLocked}
                    onClick={() => setUnit(u)}
                    className={`rounded-lg text-xs font-semibold transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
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
            {isUnitLocked && (
              <p className="mt-1 text-[11px] text-[#6B6080]">
                Kosongkan stok dulu untuk ganti satuan
              </p>
            )}
          </div>

          {/* Min. Stok & Tanggal Expired */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#1F1633] mb-1">
                Min. Stok
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  inputMode="numeric"
                  value={minStockText}
                  onChange={(e) => handleMinStockChange(e.target.value)}
                  className="w-full h-10 pl-3.5 pr-14 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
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
                value={expiredAt}
                onChange={(e) => setExpiredAt(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] tabular-nums focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
              />
            </div>
          </div>

          {/* Total Harga Stok */}
          <div>
            <label className="block text-xs font-semibold text-[#1F1633] mb-1">
              Total Harga Stok ({ingredient.stock.toLocaleString('id-ID')}{' '}
              {ingredient.unit}){' '}
              <span className="text-[#6B6080] font-normal">(opsional)</span>
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                disabled={ingredient.stock <= 0}
                value={totalCostText}
                onChange={(e) => {
                  setTotalCostText(formatTotalCostInput(e.target.value));
                  setIsTotalCostDirty(true);
                }}
                placeholder="0"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm font-semibold tabular-nums text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
            {ingredient.stock <= 0 ? (
              <div className="mt-1.5 space-y-0.5 text-xs text-[#6B6080] tabular-nums">
                <p>
                  Stok sedang kosong. Isi total harga lewat + Bahan Masuk saat restok.
                </p>
                {ingredient.unitCost && ingredient.unitCost > 0 && (
                  <p>
                    Modal terakhir:{' '}
                    {formatUnitCost(ingredient.unitCost, ingredient.unit)}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[#6B6080] tabular-nums">
                {!isTotalCostDirty && ingredient.unitCost && ingredient.unitCost > 0
                  ? `Modal otomatis: ${formatUnitCost(
                      ingredient.unitCost,
                      ingredient.unit,
                    )}`
                  : parsedTotal > 0
                    ? `Modal otomatis: ${formatUnitCost(
                        parsedTotal / ingredient.stock,
                        ingredient.unit,
                      )}`
                    : `Ketik total harga (misal 120.000 untuk 20 pcs) — sistem otomatis membagi per ${ingredient.unit}.`}
              </p>
            )}
          </div>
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
            onClick={handleSave}
            className="h-10 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
          >
            Simpan Perubahan
          </button>
        </div>
      </div>
    </div>
  );
}
