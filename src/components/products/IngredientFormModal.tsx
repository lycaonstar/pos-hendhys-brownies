import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  createIngredient,
  updateIngredient,
  type IngredientCategory,
  type IngredientItem,
  type IngredientUnit,
} from '../../utils/ingredientService';
import { handleTitleCaseChange, toTitleCase } from '../../utils/textFormat';

interface IngredientFormModalProps {
  open: boolean;
  ingredient: IngredientItem | null;
  onClose: () => void;
  onSaved: (updated: IngredientItem[], message: string) => void;
}

function formatThousandsID(val: string | number): string {
  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseThousandsID(val: string): number {
  const digits = val.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function IngredientFormModal({
  open,
  ingredient,
  onClose,
  onSaved,
}: IngredientFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<IngredientCategory>('masakan');
  const [unit, setUnit] = useState<IngredientUnit>('gram');
  const [stock, setStock] = useState('');
  const [costPriceText, setCostPriceText] = useState('');
  const [expiredAt, setExpiredAt] = useState('');
  const [note, setNote] = useState('');

  const isEdit = ingredient !== null;

  useEffect(() => {
    if (!open) return;
    if (ingredient) {
      setName(ingredient.name);
      setCategory(ingredient.category);
      setUnit(ingredient.unit);
      setStock(ingredient.stock > 0 ? String(ingredient.stock) : '');
      setCostPriceText(ingredient.costPrice > 0 ? formatThousandsID(ingredient.costPrice) : '');
      setExpiredAt(ingredient.expiredAt ?? '');
      setNote(ingredient.note ?? '');
    } else {
      setName('');
      setCategory('masakan');
      setUnit('gram');
      setStock('');
      setCostPriceText('');
      setExpiredAt('');
      setNote('');
    }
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

  if (!open) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanedName = toTitleCase(name.trim());
    if (!cleanedName) return;

    const parsedStock = Number(stock);
    const safeStock = Number.isFinite(parsedStock) && parsedStock > 0 ? parsedStock : 0;
    const safeCostPrice = parseThousandsID(costPriceText);
    const cleanedExpiredAt = expiredAt.trim() || undefined;
    const cleanedNote = note.trim() ? toTitleCase(note.trim()) : undefined;

    if (ingredient) {
      const updated = updateIngredient(ingredient.id, {
        name: cleanedName,
        category,
        unit,
        stock: safeStock,
        costPrice: safeCostPrice,
        expiredAt: cleanedExpiredAt,
        note: cleanedNote,
      });
      onSaved(updated, `Bahan "${cleanedName}" berhasil diperbarui.`);
    } else {
      const updated = createIngredient({
        name: cleanedName,
        category,
        unit,
        stock: safeStock,
        costPrice: safeCostPrice,
        expiredAt: cleanedExpiredAt,
        note: cleanedNote,
      });
      onSaved(updated, `Bahan "${cleanedName}" berhasil ditambahkan.`);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#1F1633]/55 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingredient-modal-title"
    >
      <div
        className="bg-white border border-[#E9E4F5] max-w-[460px] w-full max-h-[94dvh] overflow-hidden rounded-[20px] p-5 shadow-2xl space-y-3.5 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="ingredient-modal-title"
              className="text-base font-bold text-[#1F1633] leading-snug"
            >
              {isEdit ? 'Edit Bahan Baku' : 'Tambah Bahan Baku'}
            </h2>
            <p className="text-xs text-[#6B6080] mt-0.5 leading-relaxed">
              Data bahan masakan &amp; minuman untuk diolah menjadi produk jadi (goods).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3 overflow-y-auto pr-0.5">
          <div>
            <label
              htmlFor="ingredient-name"
              className="block text-xs font-semibold text-[#1F1633] mb-1"
            >
              Nama Bahan <span className="text-rose-600">*</span>
            </label>
            <input
              id="ingredient-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => handleTitleCaseChange(e, setName)}
              placeholder="Contoh: Susu Full Cream, Minyak Goreng"
              className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ingredient-category"
                className="block text-xs font-semibold text-[#1F1633] mb-1"
              >
                Jenis Bahan
              </label>
              <select
                id="ingredient-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IngredientCategory)}
                className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
              >
                <option value="masakan">Bahan Masakan</option>
                <option value="minuman">Bahan Minuman</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ingredient-unit"
                className="block text-xs font-semibold text-[#1F1633] mb-1"
              >
                Satuan
              </label>
              <select
                id="ingredient-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as IngredientUnit)}
                className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
              >
                <option value="gram">gram</option>
                <option value="ml">ml</option>
                <option value="pcs">pcs</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ingredient-stock"
                className="block text-xs font-semibold text-[#1F1633] mb-1"
              >
                {isEdit ? 'Stok' : 'Stok Masuk'}
              </label>
              <div className="relative">
                <input
                  id="ingredient-stock"
                  type="number"
                  min="0"
                  step="any"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 pl-3 pr-14 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] tabular-nums placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6B6080]">
                  {unit}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="ingredient-cost"
                className="block text-xs font-semibold text-[#1F1633] mb-1"
              >
                Harga Modal / Beli
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6B6080]">
                  Rp
                </span>
                <input
                  id="ingredient-cost"
                  type="text"
                  inputMode="numeric"
                  value={costPriceText}
                  onChange={(e) => setCostPriceText(formatThousandsID(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] tabular-nums placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="ingredient-expired"
              className="block text-xs font-semibold text-[#1F1633] mb-1"
            >
              Tanggal Expired (opsional)
            </label>
            <input
              id="ingredient-expired"
              type="date"
              value={expiredAt}
              onChange={(e) => setExpiredAt(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
            />
          </div>

          <div>
            <label
              htmlFor="ingredient-note"
              className="block text-xs font-semibold text-[#1F1633] mb-1"
            >
              Catatan / Supplier (opsional)
            </label>
            <input
              id="ingredient-note"
              type="text"
              value={note}
              onChange={(e) => handleTitleCaseChange(e, setNote)}
              placeholder="Contoh: Supplier Susu Segar, Kemasan 1 Liter"
              className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
            />
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-10 rounded-xl border border-[#E9E4F5] bg-white text-sm font-semibold text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={name.trim() === ''}
              className="px-4 h-10 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white shadow-sm transition-colors"
            >
              Simpan Bahan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
