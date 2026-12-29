import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import type { Product } from '../../types/pos';
import {
  getCategories,
  getCategoryBadgeClass,
} from '../../utils/categoryService';
import {
  calculateRecipeMetrics,
  getIngredients,
} from '../../utils/ingredientService';
import {
  deleteProduct,
  getProducts,
  isCafeMenuProduct,
} from '../../utils/stockService';
import { ConfirmModal } from '../ui/ConfirmModal';
import { CafeMenuFormModal } from './CafeMenuFormModal';

export interface CafeMenusViewProps {
  onBack: () => void;
  onCountChange?: (count: number) => void;
}

export function CafeMenusView({ onBack, onCountChange }: CafeMenusViewProps) {
  const { showToast } = useToast();
  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [ingredients] = useState(() => getIngredients());
  const [categories] = useState(() => getCategories());

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<Product | null>(null);
  const [deletingMenu, setDeletingMenu] = useState<Product | null>(null);

  const cafeCategories = useMemo(
    () => categories.filter((c) => c.scope === 'cafe'),
    [categories],
  );

  const cafeMenus = useMemo(
    () => products.filter((p) => isCafeMenuProduct(p)),
    [products],
  );

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const catLower = selectedCategory.trim().toLowerCase();

    return cafeMenus.filter((menu) => {
      if (
        selectedCategory !== 'all' &&
        menu.category.trim().toLowerCase() !== catLower
      ) {
        return false;
      }
      if (q && !menu.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cafeMenus, searchQuery, selectedCategory]);

  const handleOpenCreate = () => {
    setEditingMenu(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (menu: Product) => {
    setEditingMenu(menu);
    setIsFormModalOpen(true);
  };

  const handleSaved = ({ menu, isNew }: { menu: Product; isNew: boolean }) => {
    const nextProducts = getProducts();
    setProducts(nextProducts);
    onCountChange?.(nextProducts.filter((p) => isCafeMenuProduct(p)).length);
    setIsFormModalOpen(false);
    setEditingMenu(null);
    showToast(
      isNew
        ? `Menu cafe "${menu.name}" berhasil ditambahkan.`
        : `Menu cafe "${menu.name}" berhasil diperbarui.`,
      'success',
    );
  };

  const handleConfirmDelete = () => {
    if (!deletingMenu) return;
    const targetName = deletingMenu.name;
    const nextProducts = deleteProduct(deletingMenu.id);
    setProducts(nextProducts);
    onCountChange?.(nextProducts.filter((p) => isCafeMenuProduct(p)).length);
    setDeletingMenu(null);
    showToast(`Menu cafe "${targetName}" berhasil dihapus.`, 'success');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 font-sans">
      {/* Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl border border-[#E9E4F5] bg-white text-[#1F1633] hover:border-[#6D28D9] hover:text-[#6D28D9] hover:bg-[#F3E8FF]/50 flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight truncate">
              Menu Cafe &amp; Resep
            </h1>
            <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080] truncate">
              Susun menu jadi dari bahan dapur. HPP &amp; stok bahan terhitung otomatis.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-semibold shadow-sm transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Menu</span>
        </button>
      </div>

      {/* Baris Filter */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#6B6080] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama menu cafe..."
            className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
          />
        </div>

        <select
          aria-label="Filter kategori menu cafe"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-white text-sm font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9] sm:min-w-[180px] shrink-0"
        >
          <option value="all">Semua Kategori</option>
          {cafeCategories.map((cat) => (
            <option key={cat.id} value={cat.name}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tabel Menu Cafe */}
      <div className="flex-1 min-h-0 overflow-hidden bg-white rounded-2xl border border-[#E9E4F5] flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain overflow-x-auto lg:overflow-x-hidden">
          {filteredMenus.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-8">
              <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center mb-3.5">
                <UtensilsCrossed className="w-7 h-7" />
              </div>
              <h2 className="text-base font-bold text-[#1F1633]">
                {cafeMenus.length === 0
                  ? 'Belum ada menu cafe'
                  : 'Menu cafe tidak ditemukan'}
              </h2>
              <p className="text-xs sm:text-sm text-[#6B6080] mt-1 max-w-sm">
                {cafeMenus.length === 0
                  ? 'Buat menu jadi (burger, minuman cafe, dll.) dari resep bahan baku agar HPP dan stok porsi terhitung otomatis.'
                  : 'Coba ubah kata kunci pencarian atau filter kategori di atas.'}
              </p>
              {cafeMenus.length === 0 && (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Menu Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-[#6B6080]">
                  <th className="py-3 px-3 xl:px-4">Menu</th>
                  <th className="py-3 px-3 xl:px-4 whitespace-nowrap">Kategori</th>
                  <th className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                    Harga Jual
                  </th>
                  <th className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                    Modal (HPP)
                  </th>
                  <th className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                    Laba &amp; Margin
                  </th>
                  <th className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                    Siap Jual
                  </th>
                  <th className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredMenus.map((menu) => {
                  const metrics = calculateRecipeMetrics(menu.recipe, ingredients);
                  const profit = menu.price - metrics.hpp;
                  const margin =
                    menu.price > 0 ? Math.round((profit / menu.price) * 100) : 0;
                  const isActive = menu.isActive !== false;
                  const portionBadgeClass =
                    metrics.availablePortions <= 0
                      ? 'bg-[#FFE4E6] text-[#BE123C]'
                      : metrics.availablePortions <= 5
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-[#D1FAE5] text-[#059669]';

                  return (
                    <tr
                      key={menu.id}
                      className={`hover:bg-[#F8F7FC]/80 transition-colors ${
                        isActive ? '' : 'opacity-65'
                      }`}
                    >
                      <td className="py-3 px-3 xl:px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-[#1F1633] leading-snug">
                            {menu.name}
                          </p>
                          {!isActive && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B] text-[10.5px] font-semibold">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6B6080] mt-0.5 tabular-nums">
                          {menu.recipe?.length || 0} bahan baku
                        </p>
                      </td>

                      <td className="py-3 px-3 xl:px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getCategoryBadgeClass(
                            menu.category,
                            categories,
                          )}`}
                        >
                          {menu.category}
                        </span>
                      </td>

                      <td className="py-3 px-3 xl:px-4 text-right font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                        Rp {menu.price.toLocaleString('id-ID')} / porsi
                      </td>

                      <td className="py-3 px-3 xl:px-4 text-right tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#1F1633]">
                          Rp {metrics.hpp.toLocaleString('id-ID')}
                        </p>
                        {metrics.missingCostCount > 0 && (
                          <span className="inline-flex items-center mt-0.5 px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-semibold">
                            Belum lengkap
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 xl:px-4 text-right tabular-nums whitespace-nowrap">
                        <p
                          className={`font-bold ${
                            profit >= 0 ? 'text-[#059669]' : 'text-[#BE123C]'
                          }`}
                        >
                          Rp {profit.toLocaleString('id-ID')}
                        </p>
                        <p className="text-[11px] text-[#6B6080]">Margin {margin}%</p>
                      </td>

                      <td className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${portionBadgeClass}`}
                        >
                          {metrics.availablePortions} porsi
                        </span>
                      </td>

                      <td className="py-3 px-3 xl:px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(menu)}
                            aria-label={`Edit ${menu.name}`}
                            title="Edit menu"
                            className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#6D28D9] hover:border-[#6D28D9] hover:bg-[#F3E8FF]/40 flex items-center justify-center transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingMenu(menu)}
                            aria-label={`Hapus ${menu.name}`}
                            title="Hapus menu"
                            className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#BE123C] hover:border-[#FECDD3] hover:bg-[#FFF1F2] flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal Tambah / Edit Menu Cafe */}
      <CafeMenuFormModal
        open={isFormModalOpen}
        menu={editingMenu}
        cafeCategories={cafeCategories}
        ingredients={ingredients}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingMenu(null);
        }}
        onSaved={handleSaved}
      />

      {/* Modal Konfirmasi Hapus */}
      <ConfirmModal
        open={deletingMenu !== null}
        variant="danger"
        title="Hapus Menu Cafe?"
        description={
          deletingMenu
            ? `Menu cafe "${deletingMenu.name}" akan dihapus permanen. Stok bahan baku dapur tidak ikut berubah.`
            : ''
        }
        confirmLabel="Hapus Menu"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingMenu(null)}
      />
    </div>
  );
}
