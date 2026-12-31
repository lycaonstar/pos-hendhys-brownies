import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Search,
  X,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { CATEGORY_TAG_STYLES, type Product } from '../../types/pos';
import {
  EXPIRY_WARNING_DAYS,
  getDaysUntilExpiry,
  getExpiryTier,
  isCafeMenuProduct,
  type ExpiryTier,
} from '../../utils/stockService';

export { getDaysUntilExpiry };

type AlertTab = 'all' | 'stock' | 'expired';

export interface ProductAlertItem {
  product: Product;
  isOutOfStock: boolean;
  isLowStock: boolean;
  daysUntilExpiry: number | null;
  expiryTier: ExpiryTier | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
  severityScore: number;
}

const INITIAL_RENDER_LIMIT = 50;

export function buildProductAlertItem(product: Product): ProductAlertItem | null {
  if (isCafeMenuProduct(product)) return null;
  const isOutOfStock = product.stock <= 0;
  const isLowStock = product.stock <= product.minStock;
  const daysUntilExpiry = getDaysUntilExpiry(product.expiredAt);
  const expiryTier = getExpiryTier(product.expiredAt, product.stock);
  const isExpired = expiryTier === 'expired';
  const isExpiringSoon = expiryTier === 'critical' || expiryTier === 'warning';

  if (!isLowStock && expiryTier === null) return null;

  let severityScore = 0;
  if (expiryTier === 'expired') severityScore += 100;
  if (isOutOfStock) severityScore += 80;
  if (expiryTier === 'critical') {
    severityScore += 60 + (EXPIRY_WARNING_DAYS - Math.max(0, daysUntilExpiry ?? 0));
  }
  if (expiryTier === 'warning') {
    severityScore += 40 + (EXPIRY_WARNING_DAYS - Math.max(0, daysUntilExpiry ?? 0));
  }
  if (isLowStock && !isOutOfStock) severityScore += 20;

  return {
    product,
    isOutOfStock,
    isLowStock,
    daysUntilExpiry,
    expiryTier,
    isExpired,
    isExpiringSoon,
    severityScore,
  };
}

interface StockAlertsModalProps {
  isOpen: boolean;
  products: readonly Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
}

export function StockAlertsModal({
  isOpen,
  products,
  onClose,
  onSelectProduct,
}: StockAlertsModalProps) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [activeTab, setActiveTab] = useState<AlertTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setActiveTab('all');
      setShowAll(false);
    }
  }, [isOpen]);

  useEffect(() => {
    setShowAll(false);
  }, [activeTab, searchQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const allAlerts = useMemo(() => {
    const items: ProductAlertItem[] = [];
    for (const product of products) {
      if (isCafeMenuProduct(product)) continue;
      const isOutOfStock = settings.lowStockAlertEnabled && product.stock <= 0;
      const isLowStock = settings.lowStockAlertEnabled && product.stock <= product.minStock;
      const daysUntilExpiry = getDaysUntilExpiry(product.expiredAt);
      const hasStock = product.stock > 0;
      const expiryTier: ExpiryTier | null =
        settings.expiryAlertEnabled && hasStock && daysUntilExpiry !== null
          ? daysUntilExpiry <= 0
            ? 'expired'
            : daysUntilExpiry <= 3
              ? 'critical'
              : daysUntilExpiry <= settings.expiryWarningDays
                ? 'warning'
                : null
          : null;
      const isExpired = expiryTier === 'expired';
      const isExpiringSoon = expiryTier === 'critical' || expiryTier === 'warning';

      if (!isLowStock && expiryTier === null) continue;

      let severityScore = 0;
      if (expiryTier === 'expired') severityScore += 100;
      if (isOutOfStock) severityScore += 80;
      if (expiryTier === 'critical') {
        severityScore += 60 + (settings.expiryWarningDays - Math.max(0, daysUntilExpiry ?? 0));
      }
      if (expiryTier === 'warning') {
        severityScore += 40 + (settings.expiryWarningDays - Math.max(0, daysUntilExpiry ?? 0));
      }
      if (isLowStock && !isOutOfStock) severityScore += 20;

      items.push({
        product,
        isOutOfStock,
        isLowStock,
        daysUntilExpiry,
        expiryTier,
        isExpired,
        isExpiringSoon,
        severityScore,
      });
    }
    items.sort((a, b) => {
      if (b.severityScore !== a.severityScore) return b.severityScore - a.severityScore;
      return a.product.name.localeCompare(b.product.name, 'id-ID');
    });
    return items;
  }, [
    products,
    settings.lowStockAlertEnabled,
    settings.expiryAlertEnabled,
    settings.expiryWarningDays,
  ]);

  const tabCounts = useMemo(() => {
    let stockCount = 0;
    let expiredCount = 0;
    for (const item of allAlerts) {
      if (item.isLowStock) stockCount += 1;
      if (item.isExpired || item.isExpiringSoon) expiredCount += 1;
    }
    return {
      all: allAlerts.length,
      stock: stockCount,
      expired: expiredCount,
    };
  }, [allAlerts]);

  const filteredAlerts = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const list = allAlerts.filter((item) => {
      if (activeTab === 'stock' && !item.isLowStock) return false;
      if (activeTab === 'expired' && item.expiryTier === null) return false;
      if (!keyword) return true;
      return (
        item.product.name.toLowerCase().includes(keyword) ||
        item.product.sku.toLowerCase().includes(keyword)
      );
    });
    if (activeTab === 'expired') {
      return [...list].sort((a, b) => {
        const diff =
          (a.daysUntilExpiry ?? Number.POSITIVE_INFINITY) -
          (b.daysUntilExpiry ?? Number.POSITIVE_INFINITY);
        if (diff !== 0) return diff;
        return a.product.name.localeCompare(b.product.name, 'id-ID');
      });
    }
    return list;
  }, [allAlerts, activeTab, searchQuery]);

  const visibleAlerts = useMemo(
    () => (showAll ? filteredAlerts : filteredAlerts.slice(0, INITIAL_RENDER_LIMIT)),
    [filteredAlerts, showAll],
  );

  const remainingCount = Math.max(0, filteredAlerts.length - visibleAlerts.length);

  if (!isOpen) return null;

  const handleCheckStock = (sku: string) => {
    onClose();
    navigate(`/stok?q=${encodeURIComponent(sku)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F1633]/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-alerts-title"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white rounded-2xl border border-[#E9E4F5] shadow-[0_20px_50px_-15px_rgba(31,22,51,0.25)] overflow-hidden font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="px-5 py-4 border-b border-[#E9E4F5] flex items-center justify-between gap-3 shrink-0 bg-[#FCFBFF]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center text-[#D97706] shrink-0">
              <Bell className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <h2
                id="stock-alerts-title"
                className="text-base font-bold text-[#1F1633] leading-tight"
              >
                Peringatan Stok & Expired
              </h2>
              <p className="text-xs text-[#6B6080] mt-0.5 tabular-nums">
                {allAlerts.length > 0
                  ? `${allAlerts.length} produk perlu perhatian segera`
                  : 'Semua stok dan tanggal expired dalam kondisi aman'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup peringatan stok dan expired"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Filter Tabs */}
        {allAlerts.length > 0 && (
          <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-[#E9E4F5] space-y-3 shrink-0 bg-white">
            <div className="flex items-center gap-2.5 h-10 px-3.5 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 transition-all">
              <Search className="w-4 h-4 text-[#6B6080] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama produk atau SKU..."
                aria-label="Cari produk peringatan stok atau expired"
                className="flex-1 min-w-0 bg-transparent text-sm text-[#1F1633] placeholder:text-[#6B6080]/80 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="text-xs font-semibold text-[#6B6080] hover:text-[#1F1633]"
                >
                  Hapus
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'all' as const, label: 'Semua', count: tabCounts.all },
                { id: 'stock' as const, label: 'Stok Tipis/Habis', count: tabCounts.stock },
                { id: 'expired' as const, label: 'Expired', count: tabCounts.expired },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                      active
                        ? 'bg-[#6D28D9] text-white shadow-sm'
                        : 'bg-[#F8F7FC] text-[#6B6080] border border-[#E9E4F5] hover:border-[#6D28D9]/40 hover:text-[#5B21B6]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`min-w-[20px] h-[18px] px-1.5 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E9E4F5] text-[#2E1065]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Daftar Produk */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-[#F8F7FC]/60 min-h-[180px]">
          {allAlerts.length === 0 ? (
            <div className="py-14 px-6 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-dashed border-[#E9E4F5]">
              <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] flex items-center justify-center text-[#059669] mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#1F1633]">
                Semua stok dan tanggal expired aman.
              </p>
            </div>
          ) : visibleAlerts.length === 0 ? (
            <div className="py-12 px-6 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-dashed border-[#E9E4F5]">
              <div className="w-11 h-11 rounded-2xl bg-[#F3E8FF] flex items-center justify-center text-[#6D28D9] mb-2.5">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#1F1633]">
                Tidak ada produk yang cocok
              </p>
              <p className="text-xs text-[#6B6080] mt-1">
                Coba kata kunci lain atau ubah filter tab di atas.
              </p>
            </div>
          ) : (
            <>
              {visibleAlerts.map((item) => {
                const { product } = item;
                return (
                  <div
                    key={product.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectProduct(product)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectProduct(product);
                      }
                    }}
                    className="w-full text-left bg-white rounded-2xl border border-[#E9E4F5] p-3.5 sm:p-4 shadow-[0_2px_10px_-4px_rgba(31,22,51,0.05)] hover:border-[#6D28D9]/40 hover:bg-[#FCFBFF] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]/40"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13.5px] font-bold text-[#1F1633] leading-snug">
                            {product.name}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-tight ${CATEGORY_TAG_STYLES[product.category]}`}
                          >
                            {product.tagLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11.5px] font-medium text-[#6B6080] tabular-nums">
                            SKU: {product.sku}
                          </span>

                          {item.isOutOfStock ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#DC2626] text-[10.5px] font-bold leading-tight">
                              Habis
                            </span>
                          ) : item.isLowStock ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold leading-tight tabular-nums">
                              Stok Tipis: {product.stock}/{product.minStock}
                            </span>
                          ) : null}

                          {item.expiryTier === 'expired' && (
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFE4E6] text-[#BE123C] text-[10.5px] font-bold leading-tight">
                                Sudah Expired
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3] text-[10.5px] font-semibold leading-tight">
                                Tarik dari Display
                              </span>
                            </span>
                          )}

                          {item.expiryTier === 'critical' && item.daysUntilExpiry !== null && (
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-[10.5px] font-bold leading-tight tabular-nums">
                                Exp {item.daysUntilExpiry} hari lagi
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] border border-[#E9D5FF] text-[10.5px] font-semibold leading-tight">
                                Saran: Hibah Karyawan
                              </span>
                            </span>
                          )}

                          {item.expiryTier === 'warning' && item.daysUntilExpiry !== null && (
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold leading-tight tabular-nums">
                                Exp {item.daysUntilExpiry} hari lagi
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF9C3] text-[#854D0E] border border-[#FDE68A] text-[10.5px] font-semibold leading-tight">
                                Saran: Buat Promo
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCheckStock(product.sku);
                        }}
                        className="self-start sm:self-center inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] hover:bg-[#F3E8FF] hover:border-[#6D28D9]/40 text-[#5B21B6] text-[11.5px] font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Cek Stok</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F3E8FF]/60 hover:border-[#6D28D9]/40 text-xs font-bold text-[#5B21B6] transition-colors tabular-nums"
                >
                  Tampilkan semua (+{remainingCount} produk lainnya)
                </button>
              )}
            </>
          )}
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3.5 border-t border-[#E9E4F5] bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <p className="text-xs text-[#6B6080]">
            Peringatan ini juga tampil otomatis di Portal Supervisor.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#F8F7FC] hover:bg-[#F3E8FF] border border-[#E9E4F5] text-xs font-semibold text-[#1F1633] transition-colors shrink-0"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
