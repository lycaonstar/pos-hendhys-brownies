import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, Printer, Search, Tag, X } from 'lucide-react';
import { ProductPlaceholder } from '../components/pos/ProductPlaceholder';
import { STORE_NAME } from '../config/storeConfig';
import { useSettings } from '../context/SettingsContext';
import type { Product } from '../types/pos';
import {
  CATEGORIES_STORAGE_KEY,
  getCategories,
  getCategoryBadgeClass,
  type CategoryItem,
} from '../utils/categoryService';
import {
  getProducts,
  isCafeMenuProduct,
  PRODUCTS_STORAGE_KEY,
} from '../utils/stockService';
import { formatTaxRateLabel, getPriceWithTax } from '../utils/taxUtils';

interface QueueItem {
  productId: string;
  qty: number;
}

const LABELS_PER_PAGE = 12;
const MAX_QTY = 500;
const STORE_LOGO_PATH = '/assets/logo-hendhys.jpg';

function formatExpiryShort(expiredAt?: string): string | null {
  if (!expiredAt) return null;
  const datePart = expiredAt.split('T')[0];
  const parts = datePart.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    if (year && month && day) {
      return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year.slice(-2)}`;
    }
  }
  const parsed = new Date(expiredAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yy = String(parsed.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

interface PriceTagCardProps {
  mode: 'preview' | 'print';
  product: Product;
  storeName: string;
  showStoreName: boolean;
  showProductName: boolean;
  showPrice: boolean;
  showExpiry: boolean;
  showSku: boolean;
  isTaxActive: boolean;
  taxRate: number;
  taxRateLabel: string;
}

function PriceTagCard({
  mode,
  product,
  storeName,
  showStoreName,
  showProductName,
  showPrice,
  showExpiry,
  showSku,
  isTaxActive,
  taxRate,
  taxRateLabel,
}: PriceTagCardProps) {
  const [logoError, setLogoError] = useState(false);

  const isPrint = mode === 'print';
  const formattedExpiry = formatExpiryShort(product.expiredAt);
  const unitLabel = product.unit?.trim() || 'pcs';
  const displayPrice =
    product.price > 0
      ? getPriceWithTax(product.price, isTaxActive, taxRate)
      : 0;
  const hasFooter = showSku || (showExpiry && Boolean(formattedExpiry));

  return (
    <div
      className={
        isPrint
          ? 'price-tag-a4-card bg-[#FFFFFF] overflow-hidden flex flex-col'
          : 'bg-[#FFFFFF] overflow-hidden flex flex-col rounded-xl border border-[#E9E4F5] shadow-sm w-full max-w-[270px] mx-auto'
      }
    >
      {/* A. Header Ungu-Emas */}
      {showStoreName && (
        <div
          className={`bg-[#2E1065] border-b-2 border-[#E5C158] flex items-center justify-center gap-1.5 shrink-0 ${
            isPrint ? 'px-[3mm] py-[1.6mm]' : 'px-3 py-1.5'
          }`}
        >
          {!logoError && (
            <img
              src={STORE_LOGO_PATH}
              alt=""
              onError={() => setLogoError(true)}
              className={`rounded-full object-cover shrink-0 ${
                isPrint ? 'w-[3.4mm] h-[3.4mm]' : 'w-3.5 h-3.5'
              }`}
            />
          )}
          <span
            className={`uppercase font-bold text-white tracking-[0.14em] truncate leading-none ${
              isPrint ? 'text-[6.5pt]' : 'text-[9px]'
            }`}
          >
            {storeName}
          </span>
        </div>
      )}

      {/* B. Isi Tengah */}
      <div
        className={`flex-1 flex flex-col items-center justify-center text-center min-h-0 ${
          isPrint ? 'px-[3mm] py-[2mm]' : 'px-3 py-3'
        }`}
      >
        {showProductName && (
          <>
            <p
              className={`uppercase font-bold text-[#1F1633] tracking-wide leading-tight line-clamp-2 ${
                isPrint ? 'text-[9.5pt]' : 'text-[13px]'
              }`}
            >
              {product.name}
            </p>
            {product.category && (
              <p
                className={`text-[#6B6080] leading-tight mt-0.5 truncate max-w-full ${
                  isPrint ? 'text-[7pt]' : 'text-[10px]'
                }`}
              >
                {product.category}
              </p>
            )}
          </>
        )}

        {showPrice &&
          (product.price > 0 ? (
            <>
              <div className="inline-flex items-baseline justify-center mt-1.5 tabular-nums">
                <span
                  className={`font-extrabold text-[#1F1633] tracking-tight leading-none ${
                    isPrint ? 'text-[17pt]' : 'text-[24px]'
                  }`}
                >
                  Rp {displayPrice.toLocaleString('id-ID')}
                </span>
                <span
                  className={`font-semibold text-[#1F1633] ml-1 ${
                    isPrint ? 'text-[8pt]' : 'text-[11px]'
                  }`}
                >
                  /{unitLabel}
                </span>
              </div>
              {isTaxActive && (
                <p
                  className={`text-[#6B6080] mt-1 tabular-nums leading-none ${
                    isPrint ? 'text-[6pt]' : 'text-[8.5px]'
                  }`}
                >
                  1 {unitLabel} • Incl. PPN {taxRateLabel}
                </p>
              )}
            </>
          ) : (
            <p
              className={`font-medium text-amber-600 mt-1.5 ${
                isPrint ? 'text-[8pt]' : 'text-xs'
              }`}
            >
              Harga belum diatur
            </p>
          ))}
      </div>

      {/* C. Footer Kartu — SKU Teks Polos & Expired */}
      {hasFooter && (
        <div
          className={`border-t border-[#E9E4F5] flex items-center justify-between gap-2 text-[#6B6080] tabular-nums shrink-0 ${
            isPrint
              ? 'px-[3mm] py-[1.4mm] text-[6.5pt]'
              : 'px-3 py-1.5 text-[9px]'
          }`}
        >
          {showSku && (
            <span className="font-mono tracking-wide truncate">
              {product.sku?.trim() ? `SKU: ${product.sku.trim()}` : 'SKU: -'}
            </span>
          )}
          {showExpiry && formattedExpiry && (
            <span className="whitespace-nowrap ml-auto">
              EXP: {formattedExpiry}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default function LabelsPage() {
  const { settings } = useSettings();
  const isTaxActive = Boolean(settings.taxEnabled && settings.taxRate > 0);
  const taxRateLabel = formatTaxRateLabel(settings.taxRate);

  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [categories, setCategories] = useState<CategoryItem[]>(() =>
    getCategories(),
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selectedPreviewId, setSelectedPreviewId] = useState<string | null>(
    null,
  );

  const [showStoreName, setShowStoreName] = useState(true);
  const [showProductName, setShowProductName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showExpiry, setShowExpiry] = useState(true);
  const [showSku, setShowSku] = useState(true);

  const storeName = STORE_NAME.trim() || "HENDHY'S BROWNIES";

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === PRODUCTS_STORAGE_KEY || event.key === null) {
        setProducts(getProducts());
      }
      if (event.key === CATEGORIES_STORAGE_KEY || event.key === null) {
        setCategories(getCategories());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-labels');
    };
  }, []);

  const retailProducts = useMemo(
    () => products.filter((product) => !isCafeMenuProduct(product)),
    [products],
  );

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of retailProducts) {
      map.set(product.id, product);
    }
    return map;
  }, [retailProducts]);

  const queueMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of queue) {
      map.set(item.productId, item.qty);
    }
    return map;
  }, [queue]);

  const resolvedQueue = useMemo(() => {
    const list: Array<{ product: Product; qty: number }> = [];
    for (const item of queue) {
      const product = productMap.get(item.productId);
      if (product) {
        list.push({ product, qty: item.qty });
      }
    }
    return list;
  }, [queue, productMap]);

  const totalLabels = useMemo(
    () => resolvedQueue.reduce((sum, item) => sum + item.qty, 0),
    [resolvedQueue],
  );

  const previewProduct = useMemo(() => {
    if (resolvedQueue.length === 0) return null;
    if (selectedPreviewId) {
      const found = resolvedQueue.find(
        (item) => item.product.id === selectedPreviewId,
      );
      if (found) return found.product;
    }
    return resolvedQueue[0].product;
  }, [resolvedQueue, selectedPreviewId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return retailProducts.filter((product) => {
      if (selectedCategory !== 'Semua' && product.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const nameMatch = product.name.toLowerCase().includes(q);
      const skuMatch = (product.sku ?? '').toLowerCase().includes(q);
      return nameMatch || skuMatch;
    });
  }, [retailProducts, searchQuery, selectedCategory]);

  const handleAddToQueue = (product: Product) => {
    setQueue((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id
            ? { ...item, qty: Math.min(MAX_QTY, item.qty + 1) }
            : item,
        );
      }
      return [...prev, { productId: product.id, qty: 1 }];
    });
    setSelectedPreviewId(product.id);
  };

  const handleUpdateQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setQueue((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    const clamped = Math.min(MAX_QTY, Math.max(1, Math.floor(nextQty)));
    setQueue((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, qty: clamped } : item,
      ),
    );
  };

  const handleRemoveFromQueue = (productId: string) => {
    setQueue((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleClearQueue = () => {
    setQueue([]);
    setSelectedPreviewId(null);
  };

  const handlePrint = () => {
    if (totalLabels === 0) return;
    document.body.classList.add('printing-labels');
    window.addEventListener(
      'afterprint',
      () => {
        document.body.classList.remove('printing-labels');
      },
      { once: true },
    );
    window.print();
  };

  const printPages = useMemo(() => {
    const labels: Array<{ key: string; product: Product }> = [];
    for (const item of resolvedQueue) {
      for (let i = 0; i < item.qty; i += 1) {
        labels.push({ key: `${item.product.id}-${i}`, product: item.product });
      }
    }
    const pages: Array<Array<{ key: string; product: Product }>> = [];
    for (let i = 0; i < labels.length; i += LABELS_PER_PAGE) {
      pages.push(labels.slice(i, i + LABELS_PER_PAGE));
    }
    return pages;
  }, [resolvedQueue]);

  return (
    <>
      <div className="flex-1 min-h-0 h-full w-full flex flex-col lg:flex-row overflow-hidden bg-[#F8F7FC] font-sans">
        {/* Kolom Kiri — Pilih Produk */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col p-4 sm:p-5 lg:p-6 gap-3.5 overflow-hidden">
          {/* Header */}
          <header className="shrink-0 space-y-2">
            <div>
              <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
                Cetak Label Harga Display
              </h1>
              <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
                Buat label harga (price tag) untuk ditempel di rak display,
                etalase, showcase, dan counter
              </p>
            </div>

            {/* Strip 3 Langkah */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
              <span
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  resolvedQueue.length === 0
                    ? 'bg-[#F3E8FF] text-[#6D28D9]'
                    : 'bg-[#D1FAE5] text-[#047857]'
                }`}
              >
                1. Pilih Produk
              </span>
              <span className="text-[#6B6080]" aria-hidden="true">
                →
              </span>
              <span
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  resolvedQueue.length > 0
                    ? 'bg-[#F3E8FF] text-[#6D28D9]'
                    : 'bg-white border border-[#E9E4F5] text-[#6B6080]'
                }`}
              >
                2. Atur Jumlah &amp; Tampilan
              </span>
              <span className="text-[#6B6080]" aria-hidden="true">
                →
              </span>
              <span
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  resolvedQueue.length > 0
                    ? 'bg-[#F3E8FF] text-[#6D28D9]'
                    : 'bg-white border border-[#E9E4F5] text-[#6B6080]'
                }`}
              >
                3. Klik Cetak
              </span>
            </div>

            <div className="rounded-xl bg-[#F3E8FF]/70 border border-[#E9E4F5] px-3 py-1.5 text-[11px] font-medium text-[#6D28D9]">
              Khusus cetak label harga (price tag) untuk rak display toko.
              Mencetak label tidak mengubah stok produk.
            </div>
          </header>

          {/* Search Bar */}
          <div className="shrink-0 relative">
            <Search className="w-4 h-4 text-[#6B6080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Cari nama produk atau SKU..."
              className="w-full pl-10 pr-9 py-2.5 bg-white border border-[#E9E4F5] rounded-xl text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/20 focus:border-[#6D28D9] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Kategori */}
          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('Semua')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                selectedCategory === 'Semua'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'bg-white text-[#6B6080] border border-[#E9E4F5] hover:border-[#6D28D9]/40 hover:text-[#1F1633]'
              }`}
            >
              Semua
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat.name;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'bg-white text-[#6B6080] border border-[#E9E4F5] hover:border-[#6D28D9]/40 hover:text-[#1F1633]'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {/* Kartu Daftar Produk */}
          <div className="flex-1 min-h-0 overflow-hidden bg-white rounded-2xl border border-[#E9E4F5] flex flex-col">
            <div className="shrink-0 px-4 py-2.5 border-b border-[#E9E4F5] bg-[#F8F7FC]/60">
              <p className="text-xs font-semibold text-[#1F1633]">
                Langkah 1 — Pilih Produk ({filteredProducts.length})
              </p>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#E9E4F5]">
              {filteredProducts.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center p-8 text-center gap-2">
                  <span className="w-11 h-11 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center">
                    <Tag className="w-5 h-5" />
                  </span>
                  <p className="text-sm font-bold text-[#1F1633]">
                    Produk tidak ditemukan
                  </p>
                  <p className="text-xs text-[#6B6080] max-w-xs">
                    Coba ubah kata kunci pencarian atau pilih kategori lain.
                  </p>
                </div>
              ) : (
                filteredProducts.map((product) => {
                  const qtyInQueue = queueMap.get(product.id) ?? 0;
                  const badgeClass = getCategoryBadgeClass(
                    product.category,
                    categories,
                  );

                  return (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8F7FC]/70 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center bg-[#F8F7FC] border border-[#E9E4F5]">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <ProductPlaceholder
                              name={product.name}
                              category={product.category}
                              size="thumb"
                              className="w-full h-full"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#1F1633] truncate">
                            {product.name}
                          </p>
                          <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${badgeClass}`}
                            >
                              {product.category}
                            </span>
                            <span className="text-[11px] font-mono text-[#6B6080] whitespace-nowrap">
                              SKU: {product.sku?.trim() || '-'}
                            </span>
                            <span className="text-[11px] text-[#6B6080] whitespace-nowrap tabular-nums">
                              • Stok: {product.stock} {product.unit || 'pcs'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {product.price > 0 ? (
                          isTaxActive ? (
                            <div className="text-right tabular-nums whitespace-nowrap">
                              <p className="text-sm font-bold text-[#1F1633] leading-tight">
                                Rp{' '}
                                {getPriceWithTax(
                                  product.price,
                                  isTaxActive,
                                  settings.taxRate,
                                ).toLocaleString('id-ID')}
                              </p>
                              <p className="text-[10px] text-[#6B6080] tabular-nums leading-tight mt-0.5">
                                Dasar: Rp{' '}
                                {product.price.toLocaleString('id-ID')}
                              </p>
                            </div>
                          ) : (
                            <span className="text-sm font-bold text-[#1F1633] tabular-nums whitespace-nowrap">
                              Rp {product.price.toLocaleString('id-ID')}
                            </span>
                          )
                        ) : (
                          <span className="text-xs font-semibold text-amber-600 whitespace-nowrap">
                            Belum diatur
                          </span>
                        )}

                        {qtyInQueue === 0 ? (
                          <button
                            type="button"
                            onClick={() => handleAddToQueue(product)}
                            className="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#F3E8FF] text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white transition"
                          >
                            + Tambah
                          </button>
                        ) : (
                          <div className="shrink-0 whitespace-nowrap inline-flex items-center rounded-xl border border-[#6D28D9]/30 bg-[#F3E8FF]/50 p-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateQty(product.id, qtyInQueue - 1)
                              }
                              aria-label={`Kurangi jumlah ${product.name}`}
                              className="w-6 h-6 rounded-lg flex items-center justify-center text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="min-w-[24px] px-1 text-center text-xs font-bold text-[#2E1065] tabular-nums">
                              {qtyInQueue}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateQty(product.id, qtyInQueue + 1)
                              }
                              disabled={qtyInQueue >= MAX_QTY}
                              aria-label={`Tambah jumlah ${product.name}`}
                              className="w-6 h-6 rounded-lg flex items-center justify-center text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white disabled:opacity-40 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Kolom Kanan — Antrean & Cetak */}
        <aside className="w-full lg:w-[380px] xl:w-[410px] shrink-0 min-h-0 bg-white border-t lg:border-t-0 lg:border-l border-[#E9E4F5] flex flex-col overflow-hidden">
          {/* Header Antrean */}
          <div className="shrink-0 px-4 py-3.5 border-b border-[#E9E4F5] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-extrabold text-[#1F1633] truncate">
                Langkah 2 — Antrean Label
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-[11px] font-bold tabular-nums shrink-0 whitespace-nowrap">
                {totalLabels} label
              </span>
            </div>
            {resolvedQueue.length > 0 && (
              <button
                type="button"
                onClick={handleClearQueue}
                className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline shrink-0"
              >
                Kosongkan
              </button>
            )}
          </div>

          {/* Daftar Antrean */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-2">
            {resolvedQueue.length === 0 ? (
              <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 gap-2">
                <span className="w-11 h-11 rounded-full bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center">
                  <Tag className="w-5 h-5" />
                </span>
                <p className="text-xs font-bold text-[#1F1633]">
                  Belum ada label dipilih
                </p>
                <p className="text-[11px] text-[#6B6080] leading-relaxed max-w-[210px]">
                  Klik tombol + Tambah pada produk di sebelah kiri.
                </p>
              </div>
            ) : (
              resolvedQueue.map(({ product, qty }) => {
                const isSelected = previewProduct?.id === product.id;
                const stockQty = Math.floor(product.stock);
                return (
                  <div
                    key={product.id}
                    onClick={() => setSelectedPreviewId(product.id)}
                    className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-[#F3E8FF]/45 border-[#6D28D9]/40'
                        : 'bg-white border-[#E9E4F5] hover:border-[#6D28D9]/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-xs text-[#1F1633]">
                          {product.name}
                        </p>
                        <p className="font-mono text-[10px] text-[#6B6080] truncate">
                          SKU: {product.sku?.trim() || '-'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleRemoveFromQueue(product.id);
                        }}
                        aria-label={`Hapus ${product.name} dari antrean`}
                        className="p-1 rounded-lg text-[#6B6080] hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateQty(product.id, Math.max(1, qty - 1))
                          }
                          disabled={qty <= 1}
                          aria-label="Kurangi jumlah"
                          className="w-6 h-6 rounded-lg border border-[#E9E4F5] bg-white flex items-center justify-center text-[#1F1633] hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-40 transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={MAX_QTY}
                          value={qty}
                          onChange={(event) => {
                            const val = parseInt(event.target.value, 10);
                            if (Number.isFinite(val)) {
                              handleUpdateQty(product.id, Math.max(1, val));
                            }
                          }}
                          aria-label={`Jumlah label ${product.name}`}
                          className="w-12 h-6 text-center text-xs font-bold text-[#1F1633] border border-[#E9E4F5] rounded-lg bg-white tabular-nums focus:outline-none focus:border-[#6D28D9]"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(product.id, qty + 1)}
                          disabled={qty >= MAX_QTY}
                          aria-label="Tambah jumlah"
                          className="w-6 h-6 rounded-lg border border-[#E9E4F5] bg-white flex items-center justify-center text-[#1F1633] hover:border-[#6D28D9] hover:text-[#6D28D9] disabled:opacity-40 transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={stockQty <= 0}
                        onClick={() =>
                          handleUpdateQty(product.id, Math.max(1, stockQty))
                        }
                        className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#F3E8FF] text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors tabular-nums"
                      >
                        = Stok
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pratinjau 1 Label Harga Display */}
          {previewProduct && (
            <div className="shrink-0 px-4 py-2.5 border-t border-[#E9E4F5] bg-[#F8F7FC]/70 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#6B6080] truncate">
                Pratinjau Label Harga Display ({previewProduct.name})
              </p>
              <PriceTagCard
                mode="preview"
                product={previewProduct}
                storeName={storeName}
                showStoreName={showStoreName}
                showProductName={showProductName}
                showPrice={showPrice}
                showExpiry={showExpiry}
                showSku={showSku}
                isTaxActive={isTaxActive}
                taxRate={settings.taxRate}
                taxRateLabel={taxRateLabel}
              />
              <p className="text-[10px] text-[#6B6080] text-center mt-1.5">
                Format cetak: A4 Grid — 12 label/hal (6×2)
              </p>
            </div>
          )}

          {/* Pengaturan Cetak */}
          <div className="shrink-0 px-4 py-2.5 border-t border-[#E9E4F5] bg-white space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                <span className="font-semibold text-[#6B6080] shrink-0">
                  Kertas:
                </span>
                <span className="font-semibold text-[#1F1633] truncate">
                  A4 Grid Label Harga (12 label/hal - 6×2)
                </span>
              </div>
              <span className="text-[11px] text-[#6D28D9] font-medium tabular-nums whitespace-nowrap shrink-0">
                {totalLabels > 0
                  ? `Estimasi ${Math.ceil(totalLabels / LABELS_PER_PAGE)} hal`
                  : '6 kiri × 6 kanan'}
              </span>
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-[#1F1633]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showStoreName}
                  onChange={(event) => setShowStoreName(event.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Nama Toko</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showProductName}
                  onChange={(event) => setShowProductName(event.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Nama Produk</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(event) => setShowPrice(event.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Harga &amp; Satuan (/pcs)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showExpiry}
                  onChange={(event) => setShowExpiry(event.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Tanggal Expired</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={showSku}
                  onChange={(event) => setShowSku(event.target.checked)}
                  className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]/30 accent-[#6D28D9]"
                />
                <span>Kode SKU</span>
              </label>
            </div>

            {isTaxActive && (
              <p className="text-[11px] text-[#6D28D9] bg-[#F3E8FF]/70 rounded-lg px-2.5 py-1.5">
                Harga pada label otomatis termasuk PPN {taxRateLabel}.
              </p>
            )}

            <p className="text-[10px] text-[#6B6080] leading-snug">
              Gunakan kertas A4, skala 100%, dan aktifkan Background graphics
              agar warna ungu header tercetak.
            </p>
          </div>

          {/* Footer Cetak */}
          <div className="shrink-0 p-3.5 border-t border-[#E9E4F5] bg-white">
            <button
              type="button"
              disabled={totalLabels === 0}
              onClick={handlePrint}
              className="w-full py-2.5 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span className="tabular-nums">
                3. Cetak {totalLabels} Label Harga
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Area Cetak Khusus A4 Grid — Label Harga Display */}
      {createPortal(
        <div
          className="hidden print-only-labels"
          data-paper-size="a4"
          data-label-mode="price-tag"
          aria-hidden="true"
        >
          {printPages.map((pageLabels, pageIndex) => (
            <div key={`page-${pageIndex}`} className="label-a4-page">
              {pageLabels.map(({ key, product }) => (
                <PriceTagCard
                  key={key}
                  mode="print"
                  product={product}
                  storeName={storeName}
                  showStoreName={showStoreName}
                  showProductName={showProductName}
                  showPrice={showPrice}
                  showExpiry={showExpiry}
                  showSku={showSku}
                  isTaxActive={isTaxActive}
                  taxRate={settings.taxRate}
                  taxRateLabel={taxRateLabel}
                />
              ))}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
