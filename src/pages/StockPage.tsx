import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Package,
  PackageX,
  Plus,
  Search,
} from 'lucide-react';
import { ProductPlaceholder } from '../components/pos/ProductPlaceholder';
import { StockInModal } from '../components/stock/StockInModal';
import { StockOpnameModal } from '../components/stock/StockOpnameModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Product } from '../types/pos';
import {
  CATEGORIES_STORAGE_KEY,
  getCategories,
  getCategoryBadgeClass,
  type CategoryItem,
} from '../utils/categoryService';
import { formatRupiah } from '../utils/currencyUtils';
import {
  EXPIRY_WARNING_DAYS,
  PRODUCTS_STORAGE_KEY,
  STOCK_MUTATIONS_STORAGE_KEY,
  getDaysUntilExpiry,
  getExpiryTier,
  getProducts,
  getStockMutations,
  getStockStatus,
  isCafeMenuProduct,
  type StockMutation,
  type StockMutationType,
  type StockStatus,
} from '../utils/stockService';

type StockTab = 'all' | 'low' | 'expiring' | 'mutations';

const PREVIEW_LIMIT = 5;

const ID_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '-';
  const day = String(date.getDate()).padStart(2, '0');
  const month = ID_MONTHS_SHORT[date.getMonth()] ?? 'Jan';
  return `${day} ${month} ${date.getFullYear()}`;
}

function formatMutationTimeParts(iso: string): { date: string; time: string } {
  const dateObj = new Date(iso);
  if (Number.isNaN(dateObj.getTime())) return { date: '-', time: '' };
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = ID_MONTHS_SHORT[dateObj.getMonth()] ?? 'Jan';
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  return { date: `${day} ${month}`, time: `${hours}:${minutes}` };
}

const STATUS_BADGE_META: Record<StockStatus, { label: string; className: string }> = {
  out: { label: 'Habis', className: 'bg-[#FFE4E6] text-[#BE123C]' },
  expired: { label: 'Expired', className: 'bg-[#FFE4E6] text-[#BE123C]' },
  expiring: { label: 'Segera Expired', className: 'bg-[#FFEDD5] text-[#C2410C]' },
  low: { label: 'Stok Tipis', className: 'bg-[#FEF3C7] text-[#B45309]' },
  safe: { label: 'Aman', className: 'bg-[#D1FAE5] text-[#059669]' },
};

const MUTATION_BADGE_META: Record<StockMutationType, { label: string; className: string }> = {
  in: { label: 'Stok Masuk', className: 'bg-[#D1FAE5] text-[#059669]' },
  sale: { label: 'Penjualan', className: 'bg-[#F3E8FF] text-[#6D28D9]' },
  void_return: { label: 'Retur Void', className: 'bg-[#E0F2FE] text-[#0284C7]' },
  opname: { label: 'Opname', className: 'bg-[#FEF3C7] text-[#B45309]' },
};

export default function StockPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isSupervisor = user?.role === 'supervisor';

  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [categories, setCategories] = useState<CategoryItem[]>(() => getCategories());
  const [mutations, setMutations] = useState<StockMutation[]>(() => getStockMutations());
  const [activeTab, setActiveTab] = useState<StockTab>('all');
  const [mutationTypeFilter, setMutationTypeFilter] = useState<'all' | StockMutation['type']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [isTableExpanded, setIsTableExpanded] = useState(false);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const [isStockInOpen, setIsStockInOpen] = useState(false);
  const [isOpnameOpen, setIsOpnameOpen] = useState(false);
  const [stockInProductId, setStockInProductId] = useState<string | null>(null);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === PRODUCTS_STORAGE_KEY ||
        event.key === STOCK_MUTATIONS_STORAGE_KEY ||
        event.key === null
      ) {
        setProducts(getProducts());
        setMutations(getStockMutations());
      }
      if (event.key === CATEGORIES_STORAGE_KEY || event.key === null) {
        setCategories(getCategories());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const categoryPills = useMemo(
    () => [
      { value: 'Semua', label: 'Semua Kategori' },
      ...categories.map((cat) => ({ value: cat.name, label: cat.name })),
    ],
    [categories],
  );

  const retailProducts = useMemo(
    () => products.filter((product) => !isCafeMenuProduct(product)),
    [products],
  );

  const kpi = useMemo(() => {
    let totalUnits = 0;
    let lowCount = 0;
    let outCount = 0;
    let expiringCount = 0;

    for (const product of retailProducts) {
      totalUnits += Math.max(0, product.stock);
      if (product.stock <= 0) {
        outCount += 1;
      } else if (product.stock <= product.minStock) {
        lowCount += 1;
      }
      if (getExpiryTier(product.expiredAt, product.stock) !== null) {
        expiringCount += 1;
      }
    }

    return { totalUnits, lowCount, outCount, expiringCount };
  }, [retailProducts]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const catFilterLower = categoryFilter.trim().toLowerCase();
    return retailProducts.filter((product) => {
      if (
        categoryFilter !== 'Semua' &&
        product.category.trim().toLowerCase() !== catFilterLower
      ) {
        return false;
      }
      if (activeTab === 'low' && product.stock > product.minStock) {
        return false;
      }
      if (activeTab === 'expiring') {
        if (getExpiryTier(product.expiredAt, product.stock) === null) return false;
      }
      if (query) {
        const hay = `${product.name} ${product.sku} ${product.category}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [retailProducts, categoryFilter, activeTab, searchQuery]);

  const mutationCounts = useMemo(() => {
    const counts: Record<'all' | StockMutation['type'], number> = {
      all: mutations.length,
      opname: 0,
      in: 0,
      sale: 0,
      void_return: 0,
    };
    for (const entry of mutations) {
      if (entry.type in counts) {
        counts[entry.type] += 1;
      }
    }
    return counts;
  }, [mutations]);

  const filteredMutations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return mutations.filter((entry) => {
      if (mutationTypeFilter !== 'all' && entry.type !== mutationTypeFilter) {
        return false;
      }
      if (!query) return true;
      const hay = `${entry.productName} ${entry.batchCode ?? ''} ${entry.note ?? ''} ${entry.actorName}`.toLowerCase();
      return hay.includes(query);
    });
  }, [mutations, mutationTypeFilter, searchQuery]);

  const visibleProducts = useMemo(
    () => (isTableExpanded ? filteredProducts : filteredProducts.slice(0, PREVIEW_LIMIT)),
    [filteredProducts, isTableExpanded],
  );

  const visibleMutations = useMemo(
    () => (isTableExpanded ? filteredMutations : filteredMutations.slice(0, PREVIEW_LIMIT)),
    [filteredMutations, isTableExpanded],
  );

  const currentItemCount =
    activeTab === 'mutations' ? filteredMutations.length : filteredProducts.length;
  const hasMoreRows = currentItemCount > PREVIEW_LIMIT;

  const handleToggleTableExpand = () => {
    if (isTableExpanded) {
      setIsTableExpanded(false);
      if (tableScrollRef.current) {
        tableScrollRef.current.scrollTop = 0;
      }
    } else {
      setIsTableExpanded(true);
    }
  };

  const handleOpenStockIn = (productId: string | null = null) => {
    setStockInProductId(productId);
    setIsStockInOpen(true);
  };

  const handleStockInSaved = (
    updatedProducts: Product[],
    productName: string,
    qty: number,
    customToast?: string,
  ) => {
    const matched = updatedProducts.find(
      (p) => (stockInProductId && p.id === stockInProductId) || p.name === productName,
    );
    const unitLabel = matched?.unit ? ` ${matched.unit}` : '';
    setProducts(updatedProducts);
    setMutations(getStockMutations());
    setIsStockInOpen(false);
    setStockInProductId(null);
    showToast(
      customToast ?? `Stok masuk ${productName} (+${qty}${unitLabel}) berhasil disimpan.`,
      'success',
    );
  };

  return (
    <div className="flex flex-col lg:flex-1 lg:min-h-0 min-w-0 bg-[#F8F7FC] p-4 sm:p-5 lg:p-6 gap-3.5 font-sans">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
            Manajemen Stok
          </h1>
          <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
            Pantau ketersediaan barang dan tanggal kadaluarsa
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setIsOpnameOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#260D4E] hover:bg-[#36156E] border border-[#D8B36A]/50 text-[#F4D996] text-xs sm:text-sm font-semibold transition-colors shadow-sm"
          >
            <ClipboardList className="w-4 h-4" />
            <span>Stok Opname (SO)</span>
          </button>
          {isSupervisor && (
            <button
              type="button"
              onClick={() => handleOpenStockIn(null)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Stok Masuk</span>
            </button>
          )}
        </div>
      </header>

      {/* 4 Kartu Ringkasan KPI */}
      <section
        aria-label="Ringkasan statistik stok"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0"
      >
        <div className="bg-white rounded-2xl border border-[#E9E4F5] py-3 px-4 flex items-center justify-between gap-3 shadow-sm">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#6B6080]">Total Item Stok</p>
            <p className="mt-1 text-lg sm:text-xl font-extrabold text-[#2E1065] tabular-nums">
              {kpi.totalUnits}{' '}
              <span className="text-xs font-semibold text-[#6B6080]">Unit</span>
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </span>
        </div>

        <div
          className={`bg-white rounded-2xl border py-3 px-4 flex items-center justify-between gap-3 shadow-sm ${
            kpi.lowCount > 0 ? 'border-[#F59E0B]/60' : 'border-[#E9E4F5]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#6B6080]">Stok Menipis</p>
            <p
              className={`mt-1 text-lg sm:text-xl font-extrabold tabular-nums ${
                kpi.lowCount > 0 ? 'text-[#B45309]' : 'text-[#1F1633]'
              }`}
            >
              {kpi.lowCount}{' '}
              <span className="text-xs font-semibold text-[#6B6080]">Produk</span>
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </span>
        </div>

        <div
          className={`bg-white rounded-2xl border py-3 px-4 flex items-center justify-between gap-3 shadow-sm ${
            kpi.outCount > 0 ? 'border-[#FDA4AF]' : 'border-[#E9E4F5]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#6B6080]">Stok Habis</p>
            <p
              className={`mt-1 text-lg sm:text-xl font-extrabold tabular-nums ${
                kpi.outCount > 0 ? 'text-[#BE123C]' : 'text-[#1F1633]'
              }`}
            >
              {kpi.outCount}{' '}
              <span className="text-xs font-semibold text-[#6B6080]">Produk</span>
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#FFE4E6] text-[#E11D48] flex items-center justify-center shrink-0">
            <PackageX className="w-5 h-5" />
          </span>
        </div>

        <div
          className={`bg-white rounded-2xl border py-3 px-4 flex items-center justify-between gap-3 shadow-sm ${
            kpi.expiringCount > 0 ? 'border-[#FDBA74]' : 'border-[#E9E4F5]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#6B6080]">Segera Expired (≤ {EXPIRY_WARNING_DAYS} Hari)</p>
            <p
              className={`mt-1 text-lg sm:text-xl font-extrabold tabular-nums ${
                kpi.expiringCount > 0 ? 'text-[#C2410C]' : 'text-[#1F1633]'
              }`}
            >
              {kpi.expiringCount}{' '}
              <span className="text-xs font-semibold text-[#6B6080]">Produk</span>
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#FFEDD5] text-[#EA580C] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </span>
        </div>
      </section>

      {/* Baris Filter */}
      <div className="space-y-3 shrink-0">
        {/* Baris 1: Tab & Pencarian */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex flex-wrap lg:inline-grid lg:grid-cols-[138px_124px_138px_138px] lg:gap-1 items-center gap-1 p-1 rounded-full bg-white border border-[#E9E4F5] shadow-sm w-fit">
            {(
              [
                { id: 'all', label: 'Semua Stok' },
                { id: 'low', label: 'Stok Menipis' },
                { id: 'expiring', label: 'Segera Expired' },
                { id: 'mutations', label: 'Riwayat Mutasi' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsTableExpanded(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors text-center whitespace-nowrap ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#6B6080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsTableExpanded(false);
              }}
              placeholder="Cari produk atau nomor batch..."
              aria-label="Cari produk atau nomor batch"
              className="w-full pl-10 pr-4 py-2 rounded-full bg-white border border-[#E9E4F5] text-xs lg:text-sm text-[#1F1633] placeholder:text-[#6B6080]/80 focus:outline-none focus:border-[#6D28D9] transition-colors shadow-sm"
            />
          </div>
        </div>

        {/* Baris 2: Pil Kategori (Stok) atau Pil Jenis Mutasi (Riwayat Mutasi) */}
        {activeTab === 'mutations' ? (
          <div className="flex flex-wrap items-center gap-2 lg:pl-1">
            {(
              [
                { value: 'all', label: 'Semua Mutasi' },
                { value: 'opname', label: 'Stok Opname (SO)' },
                { value: 'in', label: 'Stok Masuk' },
                { value: 'sale', label: 'Penjualan' },
                { value: 'void_return', label: 'Retur Void' },
              ] as const
            ).map((pill) => {
              const active = mutationTypeFilter === pill.value;
              const count = mutationCounts[pill.value];
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => {
                    setMutationTypeFilter(pill.value);
                    setIsTableExpanded(false);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'bg-white border border-[#E9E4F5] text-[#6B6080] hover:border-[#6D28D9]/40 hover:text-[#6D28D9]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10.5px] tabular-nums leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-[#F3E8FF] text-[#6D28D9]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5 lg:pl-1">
            {categoryPills.map((pill) => {
              const active = categoryFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(pill.value);
                    setIsTableExpanded(false);
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'bg-white border border-[#E9E4F5] text-[#6B6080] hover:border-[#6D28D9]/40 hover:text-[#6D28D9]'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Tabel Data */}
      <div className="flex flex-col min-h-0 overflow-hidden bg-white rounded-2xl border border-[#E9E4F5] shadow-sm">
        <div
          ref={tableScrollRef}
          className="min-h-0 overflow-y-auto overscroll-contain overflow-x-auto lg:overflow-x-hidden"
        >
        {activeTab === 'mutations' ? (
          filteredMutations.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-semibold text-[#1F1633]">Belum ada riwayat mutasi</p>
              <p className="text-xs text-[#6B6080] mt-1">
                Mutasi stok masuk, penjualan, dan retur void akan tercatat otomatis di sini.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-white border-b border-[#E9E4F5]">
                <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B6080]">
                  <th className="py-2.5 px-3 xl:px-4 whitespace-nowrap">Waktu</th>
                  <th className="py-2.5 px-3 xl:px-4">Produk</th>
                  <th className="py-2.5 px-3 xl:px-4 whitespace-nowrap">Jenis</th>
                  <th className="py-2.5 px-3 xl:px-4 text-right whitespace-nowrap">Perubahan</th>
                  <th className="py-2.5 px-3 xl:px-4 text-right whitespace-nowrap">Stok Akhir</th>
                  <th className="py-2.5 px-3 xl:px-4">Batch / Catatan</th>
                  <th className="py-2.5 px-3 xl:px-4">Oleh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-[13px]">
                {visibleMutations.map((entry) => {
                  const badge = MUTATION_BADGE_META[entry.type];
                  const isPositive = entry.qtyChange > 0;
                  const timeParts = formatMutationTimeParts(entry.createdAt);
                  const noteParts: string[] = [];
                  if (entry.batchCode) noteParts.push(`Batch ${entry.batchCode}`);
                  if (entry.note) noteParts.push(entry.note);
                  if (isSupervisor && typeof entry.costPrice === 'number' && entry.costPrice > 0) {
                    noteParts.push(`Beli ${formatRupiah(entry.costPrice)}`);
                  }

                  return (
                    <tr key={entry.id} className="hover:bg-[#F8F7FC] transition-colors">
                      <td className="py-2 px-3 xl:px-4 text-xs text-[#6B6080] tabular-nums whitespace-nowrap">
                        <div className="flex flex-col leading-tight">
                          <span className="font-medium text-[#1F1633]">{timeParts.date}</span>
                          {timeParts.time && (
                            <span className="text-[11px] text-[#6B6080]">{timeParts.time}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 xl:px-4 min-w-0">
                        <p className="font-semibold text-[#1F1633] leading-snug">
                          {entry.productName}
                        </p>
                      </td>
                      <td className="py-2 px-3 xl:px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td
                        className={`py-2 px-3 xl:px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                          isPositive ? 'text-[#059669]' : 'text-[#BE123C]'
                        }`}
                      >
                        {isPositive ? `+${entry.qtyChange}` : entry.qtyChange} {entry.unit}
                      </td>
                      <td className="py-2 px-3 xl:px-4 text-right font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                        {entry.stockAfter} {entry.unit}
                      </td>
                      <td className="py-2 px-3 xl:px-4 text-xs text-[#6B6080] leading-snug">
                        {noteParts.length > 0 ? noteParts.join(' • ') : '-'}
                      </td>
                      <td className="py-2 px-3 xl:px-4 text-xs font-medium text-[#1F1633] leading-snug">
                        {entry.actorName}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        ) : filteredProducts.length === 0 ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-semibold text-[#1F1633]">
              Tidak ada produk yang cocok
            </p>
            <p className="text-xs text-[#6B6080] mt-1">
              Ubah filter tab, kategori, atau kata kunci pencarian.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-white border-b border-[#E9E4F5]">
              <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B6080]">
                <th className="py-2.5 px-3 xl:px-4">Produk</th>
                <th className="py-2.5 px-3 xl:px-4 whitespace-nowrap">Kategori</th>
                <th className="py-2.5 px-3 xl:px-4 whitespace-nowrap">Sisa Stok</th>
                <th className="py-2.5 px-3 xl:px-4 text-right whitespace-nowrap">Min. Stok</th>
                <th className="py-2.5 px-3 xl:px-4 whitespace-nowrap">Tgl. Expired</th>
                <th className="py-2.5 px-3 xl:px-4 whitespace-nowrap">Status</th>
                {isSupervisor && (
                  <th className="py-2.5 px-3 xl:px-4 text-right whitespace-nowrap">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E4F5]/70 text-[13px]">
              {visibleProducts.map((product) => {
                const status = getStockStatus(product);
                const statusMeta = STATUS_BADGE_META[status];
                const daysLeft = getDaysUntilExpiry(product.expiredAt);
                const ratio = Math.min(
                  100,
                  Math.max(0, (product.stock / Math.max(product.minStock * 2, 1)) * 100),
                );
                const isLowOrOut = product.stock <= product.minStock;
                const progressColor =
                  product.stock <= 0
                    ? 'bg-[#E11D48]'
                    : product.stock <= product.minStock
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#6D28D9]';

                return (
                  <tr
                    key={product.id}
                    className={`transition-colors ${
                      product.stock <= 0
                        ? 'bg-[#FFF1F2]/60 hover:bg-[#FFE4E6]/50'
                        : 'hover:bg-[#F8F7FC]'
                    }`}
                  >
                    <td className="py-2 px-3 xl:px-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-[#E9E4F5]">
                          <ProductPlaceholder
                            name={product.name}
                            category={product.category}
                            imageUrl={product.imageUrl}
                            size="thumb"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F1633] leading-snug">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-[#6B6080]">Satuan: {product.unit}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-2 px-3 xl:px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getCategoryBadgeClass(product.category, categories)}`}
                      >
                        {product.category}
                      </span>
                    </td>

                    <td className="py-2 px-3 xl:px-4 whitespace-nowrap">
                      <div className="w-16 xl:w-20 space-y-1">
                        <p
                          className={`font-bold tabular-nums ${
                            isLowOrOut ? 'text-[#BE123C]' : 'text-[#1F1633]'
                          }`}
                        >
                          {product.stock} {product.unit}
                        </p>
                        <div className="h-1.5 w-full rounded-full bg-[#E9E4F5] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${progressColor}`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="py-2 px-3 xl:px-4 text-right text-[#6B6080] font-medium tabular-nums whitespace-nowrap">
                      {product.minStock} {product.unit}
                    </td>

                    <td className="py-2 px-3 xl:px-4 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-xs font-medium text-[#1F1633] tabular-nums whitespace-nowrap">
                          {formatShortDate(product.expiredAt)}
                        </span>
                        {(() => {
                          const expiryTier = getExpiryTier(product.expiredAt, product.stock);
                          if (!expiryTier || daysLeft === null) return null;
                          if (expiryTier === 'expired') {
                            return (
                              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap bg-[#FFE4E6] text-[#BE123C]">
                                Expired
                              </span>
                            );
                          }
                          if (expiryTier === 'critical') {
                            return (
                              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap tabular-nums bg-[#FFEDD5] text-[#C2410C]">
                                Exp {daysLeft} hari • Hibah
                              </span>
                            );
                          }
                          return (
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap tabular-nums bg-[#FEF3C7] text-[#B45309]">
                              Exp {daysLeft} hari • Promo
                            </span>
                          );
                        })()}
                      </div>
                    </td>

                    <td className="py-2 px-3 xl:px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    {isSupervisor && (
                      <td className="py-2 px-3 xl:px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenStockIn(product.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F3E8FF] hover:bg-[#6D28D9] text-[#6D28D9] hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Restok</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        </div>

        {hasMoreRows && (
          <div className="shrink-0 border-t border-[#E9E4F5] bg-[#F8F7FC]/60">
            <button
              type="button"
              onClick={handleToggleTableExpand}
              className="w-full py-2 text-xs font-semibold text-[#6D28D9] hover:bg-[#F3E8FF]/60 transition flex items-center justify-center gap-1.5"
            >
              {isTableExpanded ? (
                <>
                  <span>Tampilkan Lebih Sedikit</span>
                  <ChevronUp className="w-4 h-4" />
                </>
              ) : (
                <>
                  <span>
                    Lihat Semua ({currentItemCount}{' '}
                    {activeTab === 'mutations' ? 'mutasi' : 'produk'})
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <StockOpnameModal
        open={isOpnameOpen}
        retailProducts={retailProducts}
        actorName={user?.displayLabel ?? user?.name ?? 'Kasir'}
        onClose={() => setIsOpnameOpen(false)}
        onSaved={(summaryMessage) => {
          setProducts(getProducts());
          setMutations(getStockMutations());
          setIsOpnameOpen(false);
          showToast(summaryMessage, 'success');
        }}
      />

      {isSupervisor && (
        <StockInModal
          open={isStockInOpen}
          products={retailProducts}
          initialProductId={stockInProductId}
          onClose={() => {
            setIsStockInOpen(false);
            setStockInProductId(null);
          }}
          onSaved={handleStockInSaved}
        />
      )}
    </div>
  );
}
