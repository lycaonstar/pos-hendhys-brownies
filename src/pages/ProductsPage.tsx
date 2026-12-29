import { useEffect, useMemo, useState } from 'react';
import {
  ChefHat,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Package,
  PackageOpen,
  Pencil,
  Plus,
  Search,
  Tags,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { CafeMenusView } from '../components/products/CafeMenusView';
import { CategoryManagerModal } from '../components/products/CategoryManagerModal';
import { IngredientsView } from '../components/products/IngredientsView';
import { ProductFormDrawer } from '../components/products/ProductFormDrawer';
import { ProductPlaceholder } from '../components/pos/ProductPlaceholder';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CATEGORY_PLACEHOLDER_STYLES,
  type Product,
  type ProductCategory,
  type RestockType,
} from '../types/pos';
import {
  getCategories,
  getCategoryBadgeClass,
  type CategoryItem,
} from '../utils/categoryService';
import { formatRupiah } from '../utils/currencyUtils';
import {
  INGREDIENTS_STORAGE_KEY,
  getIngredients,
} from '../utils/ingredientService';
import {
  clearAllProducts,
  deleteProduct,
  getProducts,
  isCafeMenuProduct,
  renameProductCategory,
  toggleProductActive,
} from '../utils/stockService';

type StatusFilter = 'all' | 'active' | 'inactive';
type ViewMode = 'list' | 'grid';

const RESTOCK_LABELS: Record<RestockType, string> = {
  box: 'Box',
  karung: 'Karung',
  pcs: 'Satuan',
};

function isKnownPlaceholderCategory(category: string): category is ProductCategory {
  return category in CATEGORY_PLACEHOLDER_STYLES;
}

function getVariantCount(product: Product): number {
  if (!product.variantGroups || product.variantGroups.length === 0) return 0;
  const totalOptions = product.variantGroups.reduce(
    (sum, group) => sum + group.options.length,
    0,
  );
  return totalOptions > 0 ? totalOptions : product.variantGroups.length;
}

function ProductThumbnail({
  product,
  isActive,
}: {
  product: Product;
  isActive: boolean;
}) {
  const inactiveFilter = isActive ? '' : 'grayscale';

  if (product.imageUrl) {
    return (
      <img
        src={product.imageUrl}
        alt={product.name}
        loading="lazy"
        className={`w-10 h-10 rounded-xl object-cover shrink-0 border border-[#E9E4F5] ${inactiveFilter}`}
      />
    );
  }

  if (isKnownPlaceholderCategory(product.category)) {
    return (
      <div
        className={`w-10 h-10 rounded-xl overflow-hidden shrink-0 ${inactiveFilter}`}
      >
        <ProductPlaceholder
          name={product.name}
          category={product.category}
          size="thumb"
        />
      </div>
    );
  }

  return (
    <div
      className={`w-10 h-10 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0 ${inactiveFilter}`}
      aria-hidden="true"
    >
      <Package className="w-5 h-5" strokeWidth={1.75} />
    </div>
  );
}

export default function ProductsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isSupervisor = user?.role === 'supervisor';

  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [categories, setCategories] = useState<CategoryItem[]>(() => getCategories());
  const [activeSubView, setActiveSubView] = useState<'retail' | 'cafe' | 'ingredients'>('retail');
  const [ingredientsCount, setIngredientsCount] = useState<number>(
    () => getIngredients().length,
  );

  const refreshIngredientsCount = () => {
    setIngredientsCount(getIngredients().length);
  };

  useEffect(() => {
    refreshIngredientsCount();
    const handleStorage = (event: StorageEvent) => {
      if (event.key === INGREDIENTS_STORAGE_KEY || event.key === null) {
        refreshIngredientsCount();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const retailProducts = useMemo(
    () => products.filter((p) => !isCafeMenuProduct(p)),
    [products],
  );
  const cafeMenus = useMemo(
    () => products.filter((p) => isCafeMenuProduct(p)),
    [products],
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [currentPage, setCurrentPage] = useState(1);

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const pageSize = viewMode === 'list' ? 8 : 6;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, selectedStatus, viewMode]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let variantCount = 0;
    for (const product of retailProducts) {
      if (product.isActive !== false) activeCount += 1;
      if ((product.variantGroups?.length ?? 0) > 0) variantCount += 1;
    }
    return {
      total: retailProducts.length,
      active: activeCount,
      withVariants: variantCount,
    };
  }, [retailProducts]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const catFilter = selectedCategory.toLowerCase();

    return retailProducts.filter((product) => {
      if (query) {
        const matchesName = product.name.toLowerCase().includes(query);
        const matchesSku = (product.sku || '').toLowerCase().includes(query);
        if (!matchesName && !matchesSku) return false;
      }

      if (selectedCategory !== 'all') {
        if (product.category.trim().toLowerCase() !== catFilter) return false;
      }

      const isActive = product.isActive !== false;
      if (selectedStatus === 'active' && !isActive) return false;
      if (selectedStatus === 'inactive' && isActive) return false;

      return true;
    });
  }, [retailProducts, searchQuery, selectedCategory, selectedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safePage, pageSize]);

  const startIdx = filteredProducts.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, filteredProducts.length);

  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, index) => index + 1),
    [totalPages],
  );

  const handleOpenCreateDrawer = () => {
    setEditingProduct(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEditDrawer = (product: Product) => {
    setEditingProduct(product);
    setIsDrawerOpen(true);
  };

  const handleProductSaved = (updatedProducts: Product[], message: string) => {
    setProducts(updatedProducts);
    setIsDrawerOpen(false);
    setEditingProduct(null);
    showToast(message, 'success');
  };

  const handleToggleActive = (product: Product) => {
    const wasActive = product.isActive !== false;
    const updated = toggleProductActive(product.id);
    setProducts(updated);
    showToast(
      wasActive
        ? `"${product.name}" dinonaktifkan.`
        : `"${product.name}" diaktifkan.`,
      'info',
    );
  };

  const handleConfirmDeleteProduct = () => {
    if (!deleteTarget) return;
    const updated = deleteProduct(deleteTarget.id);
    setProducts(updated);
    showToast(`Produk "${deleteTarget.name}" berhasil dihapus.`, 'success');
    setDeleteTarget(null);
  };

  const handleConfirmClearAll = () => {
    const cleared = clearAllProducts();
    setProducts(cleared);
    setIsClearAllModalOpen(false);
    showToast('Seluruh produk di katalog berhasil dihapus.', 'success');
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
      if (selectedCategory.toLowerCase() === renamedFromTo.from.toLowerCase()) {
        setSelectedCategory(renamedFromTo.to);
      }
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedStatus('all');
  };

  if (activeSubView === 'cafe' && isSupervisor) {
    return (
      <div className="flex flex-col lg:flex-1 lg:min-h-0 gap-3 font-sans">
        <CafeMenusView
          onBack={() => {
            setProducts(getProducts());
            refreshIngredientsCount();
            setActiveSubView('retail');
          }}
          onCountChange={() => setProducts(getProducts())}
        />
      </div>
    );
  }

  if (activeSubView === 'ingredients' && isSupervisor) {
    return (
      <div className="flex flex-col lg:flex-1 lg:min-h-0 gap-3 font-sans">
        <IngredientsView
          onBack={() => {
            refreshIngredientsCount();
            setProducts(getProducts());
            setActiveSubView('retail');
          }}
          onCountChange={setIngredientsCount}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-1 lg:min-h-0 gap-3 font-sans">
      {/* Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
            Manajemen Produk
          </h1>
          <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
            Kelola katalog produk, kategori, harga modal &amp; jual, serta tipe restok
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {products.length > 0 && (
            <button
              type="button"
              onClick={() => setIsClearAllModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#BE123C] bg-white border border-[#FECDD3] hover:bg-[#FFF1F2] rounded-xl px-3 py-2 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Kosongkan Data</span>
            </button>
          )}

          {isSupervisor && (
            <button
              type="button"
              onClick={() => setActiveSubView('ingredients')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5] transition whitespace-nowrap"
            >
              <ChefHat className="w-4 h-4" />
              <span>Bahan Dapur</span>
              <span className="px-1.5 py-0.5 rounded-full bg-white/80 text-[#047857] text-[11px] font-bold tabular-nums">
                {ingredientsCount}
              </span>
            </button>
          )}

          {isSupervisor && (
            <button
              type="button"
              onClick={() => setActiveSubView('cafe')}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] hover:bg-[#FDE68A]/70 rounded-xl px-3.5 py-2 transition-colors"
            >
              <UtensilsCrossed className="w-4 h-4 text-[#D97706]" />
              <span>Menu Cafe &amp; Resep</span>
              <span className="px-1.5 py-0.5 rounded-full bg-white/80 text-[#B45309] text-[11px] font-bold tabular-nums">
                {cafeMenus.length}
              </span>
            </button>
          )}

          {isSupervisor && (
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1F1633] bg-white border border-[#E9E4F5] hover:bg-[#F8F7FC] rounded-xl px-3.5 py-2 transition-colors"
            >
              <Tags className="w-4 h-4 text-[#6D28D9]" />
              <span>Kelola Kategori</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreateDrawer}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl px-3.5 py-2 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      {/* 3 Pil Ringkasan Mini */}
      <div className="shrink-0 flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E9E4F5] text-[#6B6080]">
          <span className="w-2 h-2 rounded-full bg-[#6D28D9]" aria-hidden="true" />
          <span>Total Produk:</span>
          <span className="font-bold text-[#6D28D9]">{summary.total}</span>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E9E4F5] text-[#6B6080]">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
          <span>Produk Aktif:</span>
          <span className="font-bold text-[#1F1633]">{summary.active}</span>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E9E4F5] text-[#6B6080]">
          <span className="w-2 h-2 rounded-full bg-[#E5C158]" aria-hidden="true" />
          <span>Memiliki Varian:</span>
          <span className="font-bold text-[#1F1633]">{summary.withVariants}</span>
        </div>
      </div>

      {/* Baris Filter & Toolbar */}
      <div className="shrink-0 bg-white border border-[#E9E4F5] rounded-2xl p-2.5 flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#6B6080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama produk atau SKU/barcode..."
            className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] text-sm text-[#1F1633] placeholder:text-[#6B6080]/75 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <select
            aria-label="Filter kategori"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-10 px-3 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] text-xs sm:text-sm font-medium text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] transition-colors flex-1 sm:flex-none sm:min-w-[160px]"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.name}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as StatusFilter)}
            className="h-10 px-3 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] text-xs sm:text-sm font-medium text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#6D28D9] transition-colors flex-1 sm:flex-none sm:min-w-[135px]"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>

          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] shrink-0"
            role="group"
            aria-label="Mode tampilan produk"
          >
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Tampilan daftar"
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Tampilan grid"
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
          </div>
        </div>
      </div>

      {/* Kartu Konten Utama */}
      <div
        className={`flex flex-col ${
          filteredProducts.length === 0 ? 'flex-1' : ''
        } min-h-0 overflow-hidden bg-white rounded-2xl border border-[#E9E4F5]`}
      >
        <div
          className={`${
            filteredProducts.length === 0 ? 'flex-1' : ''
          } min-h-0 overflow-y-auto overscroll-contain overflow-x-auto lg:overflow-x-hidden`}
        >
          {filteredProducts.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-8">
              <div className="w-14 h-14 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center mb-3.5">
                <PackageOpen className="w-7 h-7" strokeWidth={1.75} />
              </div>
              <h2 className="text-base font-bold text-[#1F1633]">
                {products.length === 0
                  ? 'Katalog produk masih kosong'
                  : 'Produk tidak ditemukan'}
              </h2>
              <p className="text-xs sm:text-sm text-[#6B6080] mt-1 max-w-sm">
                {products.length === 0
                  ? 'Tambahkan produk pertama untuk mulai mengelola harga, kategori, dan stok.'
                  : 'Coba ubah kata kunci pencarian atau filter kategori dan status.'}
              </p>
              <div className="mt-4">
                {products.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenCreateDrawer}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Produk</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#E9E4F5] hover:bg-[#F8F7FC] text-[#1F1633] text-xs sm:text-sm font-semibold transition-colors"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-white border-b border-[#E9E4F5] text-[11px] font-semibold text-[#6B6080] uppercase tracking-wider">
                <tr>
                  <th className="px-3 xl:px-4 py-2.5">Produk</th>
                  <th className="px-3 xl:px-4 py-2.5">Kategori</th>
                  <th className="px-3 xl:px-4 py-2.5">Restok</th>
                  <th className="px-3 xl:px-4 py-2.5 text-right">Harga Modal</th>
                  <th className="px-3 xl:px-4 py-2.5 text-right">Harga Jual</th>
                  <th className="px-3 xl:px-4 py-2.5">Varian</th>
                  <th className="px-3 xl:px-4 py-2.5">Status</th>
                  <th className="px-3 xl:px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5] text-sm">
                {paginatedProducts.map((product) => {
                  const isActive = product.isActive !== false;
                  const restockType: RestockType = product.restockType ?? 'box';
                  const variantCount = getVariantCount(product);
                  const badgeClass = getCategoryBadgeClass(product.category, categories);

                  return (
                    <tr
                      key={product.id}
                      className={`hover:bg-[#F8F7FC]/80 transition-colors ${
                        isActive ? '' : 'opacity-65'
                      }`}
                    >
                      <td className="px-3 xl:px-4 py-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductThumbnail product={product} isActive={isActive} />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1F1633] truncate">
                              {product.name}
                            </p>
                            <p className="text-[11px] text-[#6B6080] tabular-nums truncate">
                              SKU: {product.sku || '-'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 xl:px-4 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${badgeClass}`}
                        >
                          {product.category}
                        </span>
                      </td>

                      <td className="px-3 xl:px-4 py-2 whitespace-nowrap">
                        <span className="inline-flex items-center whitespace-nowrap text-[11px] font-medium bg-[#F8F7FC] border border-[#E9E4F5] text-[#6B6080] px-2 py-0.5 rounded-full">
                          {RESTOCK_LABELS[restockType]}
                        </span>
                      </td>

                      <td className="px-3 xl:px-4 py-2 text-right tabular-nums text-[#6B6080] whitespace-nowrap text-xs sm:text-sm">
                        {product.costPrice && product.costPrice > 0
                          ? formatRupiah(product.costPrice)
                          : '-'}
                      </td>

                      <td className="px-3 xl:px-4 py-2 text-right tabular-nums whitespace-nowrap text-xs sm:text-sm">
                        {product.price > 0 ? (
                          <span className="font-bold text-[#1F1633]">
                            {formatRupiah(product.price)}
                          </span>
                        ) : (
                          <span className="font-semibold text-[#D97706]">
                            Belum diatur
                          </span>
                        )}
                      </td>

                      <td className="px-3 xl:px-4 py-2 whitespace-nowrap">
                        {variantCount > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F3E8FF] text-[#6D28D9] tabular-nums">
                            {variantCount} Varian
                          </span>
                        ) : (
                          <span className="text-xs text-[#6B6080]">-</span>
                        )}
                      </td>

                      <td className="px-3 xl:px-4 py-2 whitespace-nowrap">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isActive}
                          aria-label={`Ubah status ${product.name}`}
                          onClick={() => handleToggleActive(product)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 ${
                            isActive ? 'bg-[#6D28D9]' : 'bg-[#E9E4F5]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                              isActive ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>

                      <td className="px-3 xl:px-4 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditDrawer(product)}
                            aria-label={`Edit ${product.name}`}
                            title="Edit produk"
                            className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#6D28D9] hover:bg-[#F3E8FF] inline-flex items-center justify-center transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            aria-label={`Hapus ${product.name}`}
                            title="Hapus produk"
                            className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] inline-flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3.5">
              {paginatedProducts.map((product) => {
                const isActive = product.isActive !== false;
                const restockType: RestockType = product.restockType ?? 'box';
                const variantCount = getVariantCount(product);
                const badgeClass = getCategoryBadgeClass(product.category, categories);

                return (
                  <div
                    key={product.id}
                    className={`rounded-2xl border border-[#E9E4F5] bg-white p-3.5 flex flex-col gap-3 hover:border-[#6D28D9]/35 transition-colors ${
                      isActive ? '' : 'opacity-65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProductThumbnail product={product} isActive={isActive} />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1F1633] truncate">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-[#6B6080] tabular-nums truncate">
                            SKU: {product.sku || '-'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActive}
                        aria-label={`Ubah status ${product.name}`}
                        onClick={() => handleToggleActive(product)}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          isActive ? 'bg-[#6D28D9]' : 'bg-[#E9E4F5]'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                            isActive ? 'translate-x-4' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}
                      >
                        {product.category}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F8F7FC] border border-[#E9E4F5] text-[#6B6080]">
                        {RESTOCK_LABELS[restockType]}
                      </span>
                      {variantCount > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F3E8FF] text-[#6D28D9] tabular-nums">
                          {variantCount} Varian
                        </span>
                      )}
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-[#E9E4F5] flex items-end justify-between gap-2">
                      <div className="space-y-0.5 tabular-nums">
                        <p className="text-[11px] text-[#6B6080]">
                          Modal:{' '}
                          <span className="font-medium text-[#1F1633]">
                            {product.costPrice && product.costPrice > 0
                              ? formatRupiah(product.costPrice)
                              : '-'}
                          </span>
                        </p>
                        <p className="text-sm font-bold text-[#1F1633]">
                          {product.price > 0 ? (
                            formatRupiah(product.price)
                          ) : (
                            <span className="text-xs font-semibold text-[#D97706]">
                              Belum diatur
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditDrawer(product)}
                          aria-label={`Edit ${product.name}`}
                          title="Edit produk"
                          className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#6D28D9] hover:bg-[#F3E8FF] inline-flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(product)}
                          aria-label={`Hapus ${product.name}`}
                          title="Hapus produk"
                          className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Pagination */}
        {filteredProducts.length > 0 && (
          <div className="shrink-0 border-t border-[#E9E4F5] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B6080] tabular-nums">
            <span>
              Menampilkan {startIdx}–{endIdx} dari {filteredProducts.length} produk
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                aria-label="Halaman sebelumnya"
                className="w-7 h-7 rounded-full border border-[#E9E4F5] bg-white text-[#1F1633] hover:bg-[#F8F7FC] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {pageNumbers.map((page) => {
                const isCurrent = page === safePage;
                return (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`w-7 h-7 rounded-full text-xs font-semibold flex items-center justify-center transition-colors ${
                      isCurrent
                        ? 'bg-[#6D28D9] text-white shadow-sm'
                        : 'text-[#6B6080] hover:bg-[#F3E8FF] hover:text-[#6D28D9]'
                    }`}
                  >
                    {page}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                }
                aria-label="Halaman berikutnya"
                className="w-7 h-7 rounded-full border border-[#E9E4F5] bg-white text-[#1F1633] hover:bg-[#F8F7FC] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Drawer Tambah / Edit Produk */}
      <ProductFormDrawer
        open={isDrawerOpen}
        product={editingProduct}
        categories={categories}
        onClose={() => {
          setIsDrawerOpen(false);
          setEditingProduct(null);
        }}
        onSaved={handleProductSaved}
      />

      {/* Modal Kelola Kategori */}
      <CategoryManagerModal
        open={isCategoryModalOpen}
        categories={categories}
        products={products}
        onClose={() => setIsCategoryModalOpen(false)}
        onChange={handleCategoriesChange}
      />

      {/* Modal Konfirmasi Hapus 1 Produk */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Hapus Produk?"
        description={
          deleteTarget
            ? `Produk "${deleteTarget.name}" akan dihapus permanen dari katalog.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onConfirm={handleConfirmDeleteProduct}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Modal Konfirmasi Kosongkan Semua Produk */}
      <ConfirmModal
        open={isClearAllModalOpen}
        variant="danger"
        title="Hapus Semua Produk?"
        description={`Seluruh ${products.length} produk di katalog akan dihapus permanen agar kamu bisa mengisi ulang dari awal.`}
        confirmLabel="Ya, Hapus Semua"
        onConfirm={handleConfirmClearAll}
        onCancel={() => setIsClearAllModalOpen(false)}
      />
    </div>
  );
}
