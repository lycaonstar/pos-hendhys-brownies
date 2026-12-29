import { ChefHat, ScanBarcode } from 'lucide-react';
import type { Product } from '../../types/pos';
import { getCategoryBadgeClass } from '../../utils/categoryService';
import { formatRupiah } from '../../utils/currencyUtils';
import { isCafeMenuProduct } from '../../utils/stockService';
import { ProductPlaceholder } from './ProductPlaceholder';
import { getDaysUntilExpiry } from './StockAlertsModal';

interface ProductCardProps {
  product: Product;
  cartQty: number;
  onAdd: (product: Product) => void;
}

export function ProductCard({ product, cartQty, onAdd }: ProductCardProps) {
  const isSelected = cartQty > 0;
  const isCafe = isCafeMenuProduct(product);
  const isLowStock = product.stock <= product.minStock;
  const isOutOfStock = product.stock <= 0;
  const daysUntilExpiry = getDaysUntilExpiry(product.expiredAt);
  const showExpiryBadge = !isCafe && daysUntilExpiry !== null && daysUntilExpiry <= 7;
  const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;
  const categoryBadgeClass = getCategoryBadgeClass(product.category);

  return (
    <button
      type="button"
      onClick={() => onAdd(product)}
      className={`group relative text-left bg-white rounded-2xl overflow-hidden flex flex-col transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]/50 ${
        isSelected
          ? 'border-2 border-[#6D28D9] shadow-[0_8px_20px_-8px_rgba(109,40,217,0.3)]'
          : 'border border-[#E9E4F5] hover:border-[#6D28D9]/40 hover:shadow-[0_10px_24px_-12px_rgba(46,16,101,0.2)]'
      } ${isOutOfStock ? 'opacity-65' : 'active:scale-[0.98]'}`}
    >
      {/* Badge Qty di pojok kanan atas saat sudah di keranjang */}
      {isSelected && (
        <span
          aria-label={`${cartQty} di keranjang`}
          className="absolute top-2.5 right-2.5 z-10 min-w-[26px] h-[26px] px-1.5 rounded-full bg-[#6D28D9] text-white text-xs font-bold flex items-center justify-center shadow-md tabular-nums"
        >
          {cartQty}
        </span>
      )}

      {/* Area Foto / Placeholder */}
      <div className="relative w-full aspect-[4/3] overflow-hidden shrink-0">
        {isCafe ? (
          <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#260D4E]/90 border border-[#D8B36A]/55 text-[#F4D996] text-[10px] font-bold leading-none shadow-sm">
            <ChefHat className="w-3 h-3" />
            <span>Menu Dapur</span>
          </span>
        ) : product.isBestSeller ? (
          <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-full bg-[#E5C158] text-[#2E1065] text-[10.5px] font-bold leading-none shadow-sm">
            Best Seller
          </span>
        ) : null}
        {showExpiryBadge && daysUntilExpiry !== null && (
          <span
            className={`absolute bottom-2 left-2.5 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold leading-tight shadow-sm tabular-nums ${
              isExpired
                ? 'bg-[#DC2626] text-white'
                : 'bg-[#EA580C] text-white'
            }`}
          >
            {isExpired
              ? 'Expired'
              : daysUntilExpiry === 0
                ? 'Exp hari ini'
                : `Exp ${daysUntilExpiry} hr`}
          </span>
        )}
        <ProductPlaceholder
          name={product.name}
          category={product.category}
          imageUrl={product.imageUrl}
          className="transition-transform duration-200 group-hover:scale-105"
        />
      </div>

      {/* Info Produk */}
      <div className="p-3.5 flex flex-col flex-1 gap-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-tight truncate ${categoryBadgeClass}`}
          >
            {product.tagLabel}
          </span>
          {isOutOfStock ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#DC2626] text-[10.5px] font-semibold leading-tight shrink-0 tabular-nums">
              {isCafe ? 'Bahan Habis' : 'Habis'}
            </span>
          ) : isLowStock ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706] text-[10.5px] font-semibold leading-tight shrink-0 tabular-nums">
              {isCafe ? `Sisa ${product.stock} porsi` : `Stok Tipis: ${product.stock}`}
            </span>
          ) : (
            <span className="text-[11px] font-medium text-[#6B6080] shrink-0 tabular-nums">
              {isCafe ? `${product.stock} porsi` : `Stok: ${product.stock}`}
            </span>
          )}
        </div>

        <div>
          <h3 className="text-[13.5px] font-semibold text-[#1F1633] leading-snug line-clamp-2 min-h-[2.4em]">
            {product.name}
          </h3>
          {isCafe ? (
            <p className="inline-flex items-center gap-1 text-[11px] text-[#059669] font-medium truncate mt-0.5">
              <span>Potong bahan dapur otomatis</span>
            </p>
          ) : (
            <p className="inline-flex items-center gap-1 text-[11px] text-[#6B6080] font-mono tracking-tight truncate mt-0.5">
              <ScanBarcode className="w-3 h-3 text-[#6D28D9]/75 shrink-0" />
              <span>{product.sku?.trim() || '-'}</span>
            </p>
          )}
        </div>

        <p className="mt-auto text-[15px] font-bold text-[#2E1065] tabular-nums">
          {formatRupiah(product.price)}
          <span className="text-[11px] font-medium text-[#6B6080] ml-1">/{product.unit}</span>
        </p>
      </div>
    </button>
  );
}
