import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Product, RestockType } from '../../types/pos';
import {
  CATEGORY_COLOR_OPTIONS,
  saveCategories,
  type CategoryColorKey,
  type CategoryItem,
  type CategoryScope,
} from '../../utils/categoryService';
import { ConfirmModal } from '../ui/ConfirmModal';
import {
  handleTitleCaseChange,
  toTitleCase,
} from '../../utils/textFormat';

export interface CategoryManagerModalProps {
  open: boolean;
  categories: CategoryItem[];
  products: Product[];
  onClose: () => void;
  onChange: (
    updatedCategories: CategoryItem[],
    renamedFromTo?: { from: string; to: string },
  ) => void;
}

const RESTOCK_TYPE_LABELS: Record<RestockType, string> = {
  box: 'Box',
  karung: 'Karung',
  pcs: 'Satuan',
};

export function CategoryManagerModal({
  open,
  categories,
  products,
  onClose,
  onChange,
}: CategoryManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [colorKey, setColorKey] = useState<CategoryColorKey>('purple');
  const [defaultRestockType, setDefaultRestockType] = useState<RestockType>('box');
  const [scope, setScope] = useState<CategoryScope>('retail');
  const [scopeFilter, setScopeFilter] = useState<'all' | CategoryScope>('all');
  const [errorMessage, setErrorMessage] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setNameInput('');
    setColorKey('purple');
    setDefaultRestockType('box');
    setScope('retail');
    setErrorMessage('');
  };

  useEffect(() => {
    if (!open) {
      resetForm();
      setScopeFilter('all');
      setDeleteTarget(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || deleteTarget) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, deleteTarget, onClose]);

  const productCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      const key = product.category.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const filteredCategories = useMemo(() => {
    if (scopeFilter === 'all') return categories;
    return categories.filter((item) => (item.scope ?? 'retail') === scopeFilter);
  }, [categories, scopeFilter]);

  if (!open) return null;

  const handleStartEdit = (category: CategoryItem) => {
    setEditingId(category.id);
    setNameInput(category.name);
    setColorKey(category.colorKey);
    setDefaultRestockType(category.defaultRestockType);
    setScope(category.scope ?? 'retail');
    setErrorMessage('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = toTitleCase(nameInput.trim());
    if (!trimmedName) {
      setErrorMessage('Nama kategori tidak boleh kosong.');
      return;
    }

    const normalizedName = trimmedName.toLowerCase();
    const isDuplicate = categories.some(
      (item) =>
        item.id !== editingId && item.name.trim().toLowerCase() === normalizedName,
    );
    if (isDuplicate) {
      setErrorMessage('Nama kategori sudah digunakan.');
      return;
    }

    if (editingId) {
      const existing = categories.find((item) => item.id === editingId);
      if (!existing) {
        resetForm();
        return;
      }

      const updated = categories.map((item) =>
        item.id === editingId
          ? {
              ...item,
              name: trimmedName,
              colorKey,
              defaultRestockType,
              scope,
            }
          : item,
      );
      saveCategories(updated);
      const renamedFromTo =
        existing.name !== trimmedName
          ? { from: existing.name, to: trimmedName }
          : undefined;
      onChange(updated, renamedFromTo);
      resetForm();
      return;
    }

    const newCategory: CategoryItem = {
      id: `cat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: trimmedName,
      colorKey,
      defaultRestockType,
      scope,
    };
    const updated = [...categories, newCategory];
    saveCategories(updated);
    onChange(updated);
    resetForm();
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const updated = categories.filter((item) => item.id !== deleteTarget.id);
    saveCategories(updated);
    onChange(updated);
    if (editingId === deleteTarget.id) {
      resetForm();
    }
    setDeleteTarget(null);
  };

  const getBadgeClass = (key: CategoryColorKey): string => {
    const found = CATEGORY_COLOR_OPTIONS.find((opt) => opt.key === key);
    return found ? found.badgeClass : 'bg-[#F3E8FF] text-[#6D28D9]';
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-[#1F1633]/50 backdrop-blur-sm"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-manager-title"
      >
        <div
          className="max-w-[520px] w-full max-h-[88dvh] flex flex-col overflow-hidden rounded-[20px] bg-white border border-[#E9E4F5] shadow-2xl font-sans"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="shrink-0 px-5 py-4 flex items-start justify-between gap-3">
            <div>
              <h2
                id="category-manager-title"
                className="text-base sm:text-lg font-bold text-[#1F1633] leading-snug"
              >
                Kelola Kategori
              </h2>
              <p className="text-xs text-[#6B6080] mt-0.5">
                Atur kelompok produk, warna label, dan tipe restok bawaan.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal kelola kategori"
              className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC] flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Form Tambah / Edit */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 bg-[#F8F7FC] border-y border-[#E9E4F5] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1F1633]">
                {editingId ? 'Edit Kategori' : 'Tambah Kategori'}
              </span>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-medium text-[#6B6080] hover:text-[#1F1633] transition-colors"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => {
                  handleTitleCaseChange(e, setNameInput);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="Contoh: Tepung, Makanan, Minuman"
                className="w-full h-10 px-3.5 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
              />
              {errorMessage && (
                <p className="mt-1 text-xs font-medium text-[#BE123C]">{errorMessage}</p>
              )}
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-[#6B6080] mb-1.5">
                Jalur Kategori
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#E9E4F5]">
                <button
                  type="button"
                  onClick={() => setScope('retail')}
                  className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    scope === 'retail'
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'text-[#6B6080] hover:text-[#1F1633]'
                  }`}
                >
                  Produk Retail
                </button>
                <button
                  type="button"
                  onClick={() => setScope('cafe')}
                  className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    scope === 'cafe'
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'text-[#6B6080] hover:text-[#1F1633]'
                  }`}
                >
                  Menu Cafe
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div>
                <span className="block text-[11px] font-semibold text-[#6B6080] mb-1.5">
                  Warna Label
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {CATEGORY_COLOR_OPTIONS.map((option) => {
                    const isSelected = colorKey === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setColorKey(option.key)}
                        aria-label={`Pilih warna ${option.label}`}
                        title={option.label}
                        className={`w-6 h-6 rounded-full transition-transform ${option.dotClass} ${
                          isSelected
                            ? 'ring-2 ring-offset-2 ring-[#6D28D9] scale-105'
                            : 'hover:scale-105 opacity-85 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="category-default-restock"
                  className="block text-[11px] font-semibold text-[#6B6080] mb-1.5"
                >
                  Tipe Restok Bawaan
                </label>
                <select
                  id="category-default-restock"
                  value={defaultRestockType}
                  onChange={(e) => setDefaultRestockType(e.target.value as RestockType)}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#E9E4F5] text-xs font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
                >
                  <option value="box">Box (per pcs)</option>
                  <option value="karung">Karung (bagi berat)</option>
                  <option value="pcs">Satuan (pcs)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm"
            >
              {!editingId && <Plus className="w-4 h-4" />}
              <span>{editingId ? 'Simpan Perubahan' : 'Tambah Kategori'}</span>
            </button>
          </form>

          {/* Daftar Kategori */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2">
            <div className="flex items-center gap-1.5 pb-1">
              {(['all', 'retail', 'cafe'] as const).map((tab) => {
                const active = scopeFilter === tab;
                const label =
                  tab === 'all' ? 'Semua' : tab === 'retail' ? 'Retail' : 'Cafe';
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setScopeFilter(tab)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#6D28D9] text-white shadow-sm'
                        : 'bg-[#F8F7FC] text-[#6B6080] border border-[#E9E4F5] hover:text-[#1F1633]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {filteredCategories.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6B6080]">
                {categories.length === 0
                  ? 'Belum ada kategori. Tambahkan kategori di atas.'
                  : 'Tidak ada kategori pada jalur ini.'}
              </div>
            ) : (
              filteredCategories.map((category) => {
                const count =
                  productCountByCategory.get(category.name.trim().toLowerCase()) ?? 0;
                const isUsed = count >= 1;
                const isBeingEdited = editingId === category.id;
                const isCafe = (category.scope ?? 'retail') === 'cafe';

                return (
                  <div
                    key={category.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
                      isBeingEdited
                        ? 'border-[#6D28D9] bg-[#F3E8FF]/40'
                        : 'border-[#E9E4F5] bg-white hover:bg-[#F8F7FC]'
                    }`}
                  >
                    <div className="flex items-center flex-wrap gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${getBadgeClass(
                          category.colorKey,
                        )}`}
                      >
                        {category.name}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                          isCafe
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#F3E8FF] text-[#6D28D9]'
                        }`}
                      >
                        {isCafe ? 'Cafe' : 'Retail'}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F8F7FC] border border-[#E9E4F5] text-[#6B6080] whitespace-nowrap">
                        {RESTOCK_TYPE_LABELS[category.defaultRestockType]}
                      </span>
                      <span className="text-xs text-[#6B6080] tabular-nums whitespace-nowrap">
                        {count} produk
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(category)}
                        aria-label={`Edit kategori ${category.name}`}
                        title="Edit kategori"
                        className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#6D28D9] hover:bg-[#F3E8FF] flex items-center justify-center transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isUsed}
                        onClick={() => {
                          if (!isUsed) setDeleteTarget(category);
                        }}
                        aria-label={`Hapus kategori ${category.name}`}
                        title={
                          isUsed
                            ? 'Hapus atau pindahkan produk di kategori ini terlebih dahulu'
                            : 'Hapus kategori'
                        }
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                          isUsed
                            ? 'text-[#6B6080] opacity-40 cursor-not-allowed'
                            : 'text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2]'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Hapus Kategori?"
        description={
          deleteTarget
            ? `Kategori "${deleteTarget.name}" akan dihapus permanen dari daftar kategori.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
