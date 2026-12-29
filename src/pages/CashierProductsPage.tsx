import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  ChefHat,
  Package,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  ScanBarcode,
  Search,
  Sparkles,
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
  const navigate = useNavigate();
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

  // Sinkronisasi otomatis saat CloudSync menarik data terbaru ke localStorage
  useEffect(() => {
    const syncFromStorage = () => {
      setProducts(getProducts());
      setCategories(getCategories());
      setMutations(getStockMutations());
      setIngredientCount(getIngredients().length);
    };
    window.addEventListener('storage', syncFromStorage);
    return () => window.removeEventListener('storage', syncFromStorage);
  }, []);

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
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 flex flex-col gap-5">
          {/* Banner Mewah Alur Terstruktur */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#260D4E] via-[#34126B] to-[#1C083B] text-white p-5 sm:p-6 border border-[#D8B36A]/35 shadow-[0_20px_48px_-20px_rgba(38,13,78,0.55)] shrink-0">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full bg-[#D8B36A]/15 blur-3xl"
            />
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#D8B36A]/40 text-[#F4D996] text-[11px] font-semibold tracking-wide">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Alur Terstruktur • Retail &amp; Dapur Cafe</span>
                </span>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight">
                  Pusat Barang Masuk &amp; Dapur
                </h1>
                <p className="text-xs sm:text-sm text-[#D8CCF0] max-w-2xl">
                  Catat barang retail untuk display barcode atau bahan masakan dapur untuk resep
                  menu cafe — semua langsung siap dijual di Kasir.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white transition-colors"
                >
                  <Tags className="w-4 h-4 text-[#F4D996]" />
                  <span>Kelola Kategori</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/kasir')}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#D8B36A] hover:bg-[#E5C158] text-[#1F1633] text-sm font-bold shadow-sm transition-colors"
                >
                  <Calculator className="w-4 h-4" />
                  <span>Lanjut Jualan di Kasir</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Strip 4 Langkah Alur Operasional */}
            <div className="relative mt-5 pt-4 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                {
                  step: '01',
                  title: 'Catat Stok Masuk',
                  desc: 'Input barang retail atau bahan dapur',
                  icon: Package,
                },
                {
                  step: '02',
                  title: 'Barcode / Resep',
                  desc: 'Cetak label retail atau atur resep cafe',
                  icon: ScanBarcode,
                },
                {
                  step: '03',
                  title: 'Jual di Kasir',
                  desc: 'Scan barcode retail atau tekan menu cafe',
                  icon: Calculator,
                },
                {
                  step: '04',
                  title: 'Otomatis Tercatat',
                  desc: 'Stok/bahan terpotong & masuk Pesanan',
                  icon: ReceiptText,
                },
              ].map((item) => {
                const StepIcon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl bg-white/[0.06] border border-white/10 px-3.5 py-2.5 flex items-start gap-2.5"
                  >
                    <div className="w-7 h-7 rounded-xl bg-[#D8B36A]/20 border border-[#D8B36A]/40 text-[#F4D996] flex items-center justify-center shrink-0 mt-0.5">
                      <StepIcon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#F4D996] tracking-wide">
                        LANGKAH {item.step}
                      </p>
                      <p className="text-xs font-semibold text-white leading-snug">{item.title}</p>
                      <p className="text-[11px] text-[#C8BCE3] leading-snug mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2 Jalur Utama yang Terpisah Jelas */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 pb-2">
            {/* JALUR 1: TOKO RETAIL (DISPLAY & SCAN BARCODE) */}
            <div className="rounded-3xl bg-white border border-[#E9E4F5] shadow-[0_12px_30px_-18px_rgba(38,13,78,0.22)] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F3E8FF] to-[#E9D5FF] border border-[#6D28D9]/20 text-[#6D28D9] flex items-center justify-center shrink-0">
                      <ScanBarcode className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-[10.5px] font-bold uppercase tracking-wider">
                        Jalur 1 • Toko Retail
                      </span>
                      <h2 className="text-lg font-bold text-[#1F1633] mt-1">
                        Barang Masuk Retail &amp; Barcode Display
                      </h2>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#6B6080] leading-relaxed">
                  Khusus barang jadi untuk display rak (Brownies, Frozen Food, Es Krim, Minuman
                  Kemasan, Tepung, Bumbu). Stok otomatis dalam satuan <strong className="text-[#1F1633]">PCS</strong>{' '}
                  dan siap di-scan barcode di Kasir.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#F8F7FC] border border-[#E9E4F5] px-4 py-3">
                    <p className="text-[11px] font-semibold text-[#6B6080]">Total Produk Display</p>
                    <p className="text-xl font-bold text-[#260D4E] tabular-nums mt-0.5">
                      {retailProducts.length}{' '}
                      <span className="text-xs font-medium text-[#6B6080]">item</span>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F8F7FC] border border-[#E9E4F5] px-4 py-3">
                    <p className="text-[11px] font-semibold text-[#6B6080]">Masuk Hari Ini</p>
                    <p className="text-xl font-bold text-[#6D28D9] tabular-nums mt-0.5">
                      {todayStockInProductIds.size}{' '}
                      <span className="text-xs font-medium text-[#6B6080]">item</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[#E9E4F5]">
                <button
                  type="button"
                  onClick={() => setIsRetailStockInOpen(true)}
                  className="flex-1 min-w-[190px] inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Barang Masuk Retail</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('retail')}
                  className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-white border border-[#E9E4F5] hover:border-[#6D28D9] hover:bg-[#F3E8FF]/50 text-[#1F1633] hover:text-[#6D28D9] text-sm font-semibold transition-colors"
                >
                  <span>Daftar &amp; Cetak Barcode</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* JALUR 2: DAPUR & MENU CAFE (BAHAN BAKU -> RESEP MENU JADI) */}
            <div className="rounded-3xl bg-white border border-[#E9E4F5] shadow-[0_12px_30px_-18px_rgba(38,13,78,0.22)] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] border border-[#D8B36A]/50 text-[#92400E] flex items-center justify-center shrink-0">
                    <UtensilsCrossed className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold uppercase tracking-wider">
                      Jalur 2 • Dapur &amp; Menu Cafe
                    </span>
                    <h2 className="text-lg font-bold text-[#1F1633] mt-1">
                      Bahan Masakan → Menu Cafe &amp; Resep
                    </h2>
                  </div>
                </div>

                <p className="text-sm text-[#6B6080] leading-relaxed">
                  Untuk makanan/minuman olahan seperti <strong className="text-[#1F1633]">Burger, Kebab, &amp; Kopi</strong>.
                  Isi bahan dapur terlebih dulu, lalu atur resep menunya agar bahan otomatis
                  terpotong setiap kali kasir menekan menu.
                </p>

                {/* 2 Sub-Langkah Terhubung */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveView('ingredients')}
                    className="group rounded-2xl bg-[#F8F7FC] hover:bg-[#ECFDF5] border border-[#E9E4F5] hover:border-[#10B981]/60 p-4 text-left transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#059669]">
                        <ChefHat className="w-3.5 h-3.5" />
                        <span>TAHAP 1 • BAHAN</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#047857] text-[11px] font-bold tabular-nums">
                        {ingredientCount} bahan
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1F1633] group-hover:text-[#047857]">
                        Stok Bahan Dapur
                      </p>
                      <p className="text-[11.5px] text-[#6B6080] mt-0.5">
                        Roti, patty daging, keju, saus, kopi, susu (gram/ml/pcs).
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#059669] inline-flex items-center gap-1">
                      <span>Kelola Bahan Masuk</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveView('cafe-menus')}
                    className="group rounded-2xl bg-[#F8F7FC] hover:bg-[#FFFBEB] border border-[#E9E4F5] hover:border-[#D97706]/60 p-4 text-left transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#B45309]">
                        <UtensilsCrossed className="w-3.5 h-3.5" />
                        <span>TAHAP 2 • RESEP</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-bold tabular-nums">
                        {cafeMenus.length} menu
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1F1633] group-hover:text-[#B45309]">
                        Menu Cafe &amp; Resep
                      </p>
                      <p className="text-[11.5px] text-[#6B6080] mt-0.5">
                        Pasangkan resep bahan ke Burger/Minuman + hitung HPP otomatis.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#B45309] inline-flex items-center gap-1">
                      <span>Atur Menu &amp; Resep</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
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
