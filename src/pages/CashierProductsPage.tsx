import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChefHat,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Tags,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { CafeMenusView } from '../components/products/CafeMenusView';
import { CategoryManagerModal } from '../components/products/CategoryManagerModal';
import { IngredientsView } from '../components/products/IngredientsView';
import { ProductFormDrawer } from '../components/products/ProductFormDrawer';
import { QuickLabelPrintModal } from '../components/products/QuickLabelPrintModal';
import {
  RetailStockInModal,
  type RetailStockInSavedPayload,
} from '../components/products/RetailStockInModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useToast } from '../context/ToastContext';
import type { Product } from '../types/pos';
import {
  getCategories,
  getCategoryBadgeClass,
  type CategoryItem,
} from '../utils/categoryService';
import { getIngredients } from '../utils/ingredientService';
import {
  deleteProduct,
  getProducts,
  getStockMutations,
  isCafeMenuProduct,
  markProductsLabelPrinted,
  renameProductCategory,
  type StockMutation,
} from '../utils/stockService';
import { handleTitleCaseChange } from '../utils/textFormat';

type ActiveView = 'hub' | 'retail' | 'ingredients' | 'cafe-menus';
type RetailFilterTab = 'all' | 'today';

function isSameLocalDate(dateA: Date, dateB: Date): boolean {
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  );
}

function isCreatedTodayById(id: string, today: Date): boolean {
  const match = /(\d{13})/.exec(id);
  if (!match) return false;
  const ts = Number(match[1]);
  if (!Number.isFinite(ts)) return false;
  return isSameLocalDate(new Date(ts), today);
}

function formatExpiryDate(expiredAt?: string): string {
  if (!expiredAt) return '-';
  const trimmed = expiredAt.trim();
  if (!trimmed) return '-';

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  const parsed = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) return '-';

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export default function CashierProductsPage() {
  const { showToast } = useToast();
  const [activeView, setActiveView] = useState<ActiveView>('hub');

  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [categories, setCategories] = useState<CategoryItem[]>(() => getCategories());
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const retailCategories = useMemo(
    () => categories.filter((c) => c.scope !== 'cafe'),
    [categories],
  );
  const retailProducts = useMemo(
    () => products.filter((p) => !isCafeMenuProduct(p)),
    [products],
  );
  const cafeMenus = useMemo(
    () => products.filter((p) => isCafeMenuProduct(p)),
    [products],
  );
  const [mutations, setMutations] = useState<StockMutation[]>(() => getStockMutations());
  const [ingredientCount, setIngredientCount] = useState<number>(
    () => getIngredients().length,
  );

  // Filter states
  const [retailTab, setRetailTab] = useState<RetailFilterTab>('all');
  const [retailSearch, setRetailSearch] = useState('');

  // Modal states — Retail
  const [isProductDrawerOpen, setIsProductDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isRetailStockInOpen, setIsRetailStockInOpen] = useState(false);
  const [deletingRetailProduct, setDeletingRetailProduct] = useState<Product | null>(null);
  const [printModalState, setPrintModalState] = useState<{
    open: boolean;
    product: Product | null;
    initialQty: number;
    expiryDate?: string;
    mode: 'initial' | 'reprint';
  }>({
    open: false,
    product: null,
    initialQty: 1,
    expiryDate: undefined,
    mode: 'initial',
  });

  const todayStockInProductIds = useMemo(() => {
    const today = new Date();
    const ids = new Set<string>();
    for (const mut of mutations) {
      if (mut.type !== 'in') continue;
      const mutDate = new Date(mut.createdAt);
      if (!Number.isNaN(mutDate.getTime()) && isSameLocalDate(mutDate, today)) {
        ids.add(mut.productId);
      }
    }
    return ids;
  }, [mutations]);

  const filteredRetailProducts = useMemo(() => {
    const today = new Date();
    const q = retailSearch.trim().toLowerCase();

    return retailProducts.filter((product) => {
      if (retailTab === 'today') {
        const enteredToday =
          todayStockInProductIds.has(product.id) || isCreatedTodayById(product.id, today);
        if (!enteredToday) return false;
      }
      if (q) {
        const matchName = product.name.toLowerCase().includes(q);
        const matchSku = (product.sku ?? '').toLowerCase().includes(q);
        if (!matchName && !matchSku) return false;
      }
      return true;
    });
  }, [retailProducts, retailTab, retailSearch, todayStockInProductIds]);

  const handleOpenEditProduct = (product: Product) => {
    setEditingProduct(product);
    setIsProductDrawerOpen(true);
  };

  const handleProductSaved = (updatedProducts: Product[], message: string) => {
    setProducts(updatedProducts);
    setMutations(getStockMutations());
    showToast(message, 'success');
  };

  const handleRetailStockInSaved = ({
    product,
    addedQty,
    expiryDate,
    openPrint,
  }: RetailStockInSavedPayload) => {
    setProducts(getProducts());
    setMutations(getStockMutations());
    setIsRetailStockInOpen(false);
    showToast(`"${product.name}" (+${addedQty} pcs) tersimpan di Produk Retail.`, 'success');
    if (openPrint) {
      setPrintModalState({
        open: true,
        product,
        initialQty: addedQty,
        expiryDate,
        mode: 'initial',
      });
    }
  };

  const handleOpenReprintLabel = (product: Product) => {
    setPrintModalState({
      open: true,
      product,
      initialQty: 1,
      expiryDate: product.expiredAt,
      mode: 'reprint',
    });
  };

  const handleLabelPrinted = (qty: number) => {
    if (!printModalState.product) return;
    const updated = markProductsLabelPrinted([
      { productId: printModalState.product.id, qty },
    ]);
    setProducts(updated);
  };

  const handleConfirmDeleteRetailProduct = () => {
    if (!deletingRetailProduct) return;
    const targetName = deletingRetailProduct.name;
    const updated = deleteProduct(deletingRetailProduct.id);
    setProducts(updated);
    setDeletingRetailProduct(null);
    showToast(`Produk "${targetName}" berhasil dihapus.`, 'success');
  };

  const handleCategoriesChange = (
    _updatedCategories: CategoryItem[],
    renamedFromTo?: { from: string; to: string },
  ) => {
    setCategories(getCategories());
    if (renamedFromTo) {
      const updatedProducts = renameProductCategory(
        renamedFromTo.from,
        renamedFromTo.to,
      );
      setProducts(updatedProducts);
    }
  };

  return (
    <div className="flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[#F8F7FC] p-4 sm:p-5 lg:p-6 gap-4 font-sans">
      {activeView === 'hub' && (
        <>
          {/* Header Hub */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
                Produk
              </h1>
              <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
                Pilih jenis data yang ingin dicatat hari ini
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-white border border-[#E9E4F5] text-sm font-semibold text-[#1F1633] hover:bg-[#F3E8FF] hover:text-[#6D28D9] transition-colors shrink-0"
            >
              <Tags className="w-4 h-4" />
              <span>Kelola Kategori</span>
            </button>
          </div>

          {/* Grid 3 Kartu Utama */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-6xl">
            {/* Kartu 1: Produk Retail */}
            <button
              type="button"
              onClick={() => setActiveView('retail')}
              className="rounded-2xl border border-[#E9E4F5] bg-white p-6 text-left hover:border-[#6D28D9] hover:shadow-md transition flex flex-col justify-between gap-5 group"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center">
                  <Package className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#1F1633] group-hover:text-[#6D28D9] transition-colors">
                    Produk Retail
                  </h2>
                  <p className="text-sm text-[#6B6080] mt-1.5 leading-relaxed">
                    Buat data barang masuk untuk penjualan retail hari ini dan atur seluruh satuan
                    display ke PCS.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E9E4F5]/70">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-xs font-semibold tabular-nums">
                  {retailProducts.length} produk
                </span>
                <span className="text-sm font-semibold text-[#6D28D9] group-hover:translate-x-0.5 transition-transform">
                  Buka →
                </span>
              </div>
            </button>

            {/* Kartu 2: Bahan Masakan & Minuman */}
            <button
              type="button"
              onClick={() => setActiveView('ingredients')}
              className="rounded-2xl border border-[#E9E4F5] bg-white p-6 text-left hover:border-[#6D28D9] hover:shadow-md transition flex flex-col justify-between gap-5 group"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] text-[#059669] flex items-center justify-center">
                  <ChefHat className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#1F1633] group-hover:text-[#6D28D9] transition-colors">
                    Bahan Masakan &amp; Minuman
                  </h2>
                  <p className="text-sm text-[#6B6080] mt-1.5 leading-relaxed">
                    Khusus data bahan masakan dan bahan minuman (COGS / bahan baku) yang akan
                    menjadi produk jadi (goods).
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E9E4F5]/70">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#D1FAE5] text-[#059669] text-xs font-semibold tabular-nums">
                  {ingredientCount} bahan
                </span>
                <span className="text-sm font-semibold text-[#6D28D9] group-hover:translate-x-0.5 transition-transform">
                  Buka →
                </span>
              </div>
            </button>

            {/* Kartu 3: Menu Cafe & Resep */}
            <button
              type="button"
              onClick={() => setActiveView('cafe-menus')}
              className="rounded-2xl border border-[#E9E4F5] bg-white p-6 text-left hover:border-[#6D28D9] hover:shadow-md transition flex flex-col justify-between gap-5 group"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
                  <UtensilsCrossed className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#1F1633] group-hover:text-[#6D28D9] transition-colors">
                    Menu Cafe &amp; Resep
                  </h2>
                  <p className="text-sm text-[#6B6080] mt-1.5 leading-relaxed">
                    Buat menu jadi (burger, minuman, dll.) dari resep bahan baku dengan hitung
                    HPP otomatis.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E9E4F5]/70">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FEF3C7] text-[#D97706] text-xs font-semibold tabular-nums">
                  {cafeMenus.length} menu
                </span>
                <span className="text-sm font-semibold text-[#6D28D9] group-hover:translate-x-0.5 transition-transform">
                  Buka →
                </span>
              </div>
            </button>
          </div>
        </>
      )}

      {activeView === 'retail' && (
        <>
          {/* Header Sub-View Retail */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveView('hub')}
                aria-label="Kembali ke menu Produk"
                className="w-10 h-10 rounded-xl border border-[#E9E4F5] bg-white text-[#1F1633] hover:border-[#6D28D9] hover:text-[#6D28D9] hover:bg-[#F3E8FF]/50 flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight truncate">
                  Produk Retail
                </h1>
                <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080] truncate">
                  Semua produk display diatur dalam satuan PCS
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsRetailStockInOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Barang Masuk</span>
              </button>
            </div>
          </div>

          {/* Baris Filter Retail */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E9E4F5]">
              <button
                type="button"
                onClick={() => setRetailTab('all')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  retailTab === 'all'
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'text-[#6B6080] hover:text-[#1F1633]'
                }`}
              >
                Semua Retail
              </button>
              <button
                type="button"
                onClick={() => setRetailTab('today')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  retailTab === 'today'
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'text-[#6B6080] hover:text-[#1F1633]'
                }`}
              >
                Masuk Hari Ini
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#6B6080] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={retailSearch}
                onChange={(e) => handleTitleCaseChange(e, setRetailSearch)}
                placeholder="Cari nama produk atau SKU..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
              />
            </div>
          </div>

          {/* Tabel Produk Retail */}
          <div className="flex-1 min-h-0 overflow-hidden bg-white rounded-2xl border border-[#E9E4F5] flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain overflow-x-auto lg:overflow-x-hidden">
              {filteredRetailProducts.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-8">
                  <div className="w-12 h-12 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center mb-3">
                    <Package className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#1F1633]">
                    {retailTab === 'today'
                      ? 'Belum ada produk masuk hari ini'
                      : 'Tidak ada produk retail ditemukan'}
                  </p>
                  <p className="text-xs text-[#6B6080] mt-1 max-w-sm">
                    {retailSearch.trim()
                      ? 'Coba ubah kata kunci pencarian atau pilih tab Semua Retail.'
                      : 'Klik "+ Barang Masuk" untuk mencatat produk retail baru atau restok dalam satuan PCS.'}
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-[#6B6080]">
                      <th className="py-3 px-4">Produk</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4 text-right">Stok</th>
                      <th className="py-3 px-4">Expired</th>
                      <th className="py-3 px-4 text-right">Harga Jual</th>
                      <th className="py-3 px-4">Label</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                    {filteredRetailProducts.map((product) => {
                      const isLabelPrinted = product.labelStatus === 'printed';
                      return (
                        <tr
                          key={product.id}
                          className="hover:bg-[#F8F7FC]/80 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#1F1633] leading-snug">
                              {product.name}
                            </p>
                            <p className="text-xs font-mono text-[#6B6080] mt-0.5">
                              SKU: {product.sku || '-'}
                            </p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getCategoryBadgeClass(
                                product.category,
                                categories,
                              )}`}
                            >
                              {product.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-[#1F1633] tabular-nums whitespace-nowrap">
                            {product.stock} pcs
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-[#6B6080] tabular-nums whitespace-nowrap">
                            {formatExpiryDate(product.expiredAt)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                            Rp {product.price.toLocaleString('id-ID')} / pcs
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {isLabelPrinted ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#047857] text-[11px] font-semibold">
                                Sudah Cetak
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-semibold">
                                Belum Cetak
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenReprintLabel(product)}
                                aria-label={`Cetak Ulang Label ${product.name}`}
                                title="Cetak Ulang Label"
                                className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#6D28D9] hover:border-[#6D28D9] hover:bg-[#F3E8FF]/40 flex items-center justify-center transition-colors"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditProduct(product)}
                                aria-label={`Edit ${product.name}`}
                                title="Edit Produk"
                                className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#6D28D9] hover:border-[#6D28D9] hover:bg-[#F3E8FF]/40 flex items-center justify-center transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingRetailProduct(product)}
                                aria-label={`Hapus ${product.name}`}
                                title="Hapus Produk"
                                className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 flex items-center justify-center transition-colors"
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
        </>
      )}

      {activeView === 'ingredients' && (
        <IngredientsView
          onBack={() => {
            setIngredientCount(getIngredients().length);
            setProducts(getProducts());
            setActiveView('hub');
          }}
          onCountChange={setIngredientCount}
        />
      )}

      {activeView === 'cafe-menus' && (
        <CafeMenusView
          onBack={() => {
            setProducts(getProducts());
            setIngredientCount(getIngredients().length);
            setActiveView('hub');
          }}
          onCountChange={() => setProducts(getProducts())}
        />
      )}

      {/* Modals & Drawers */}
      <CategoryManagerModal
        open={isCategoryModalOpen}
        categories={categories}
        products={products}
        onClose={() => setIsCategoryModalOpen(false)}
        onChange={handleCategoriesChange}
      />
      <ProductFormDrawer
        open={isProductDrawerOpen}
        product={editingProduct}
        categories={categories}
        categoryScope="retail"
        onClose={() => setIsProductDrawerOpen(false)}
        onSaved={handleProductSaved}
      />

      <RetailStockInModal
        open={isRetailStockInOpen}
        retailProducts={retailProducts}
        categories={retailCategories}
        onClose={() => setIsRetailStockInOpen(false)}
        onSaved={handleRetailStockInSaved}
      />

      <QuickLabelPrintModal
        open={printModalState.open}
        product={printModalState.product}
        initialQty={printModalState.initialQty}
        expiryDate={printModalState.expiryDate}
        mode={printModalState.mode}
        onClose={() => setPrintModalState((prev) => ({ ...prev, open: false }))}
        onPrinted={handleLabelPrinted}
      />

      <ConfirmModal
        open={deletingRetailProduct !== null}
        title="Hapus Produk Retail?"
        description={
          deletingRetailProduct
            ? `Produk "${deletingRetailProduct.name}" akan dihapus permanen dari daftar Produk Retail.`
            : ''
        }
        confirmLabel="Hapus Produk"
        variant="danger"
        onConfirm={handleConfirmDeleteRetailProduct}
        onCancel={() => setDeletingRetailProduct(null)}
      />
    </div>
  );
}
