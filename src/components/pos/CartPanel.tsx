import { useEffect, useState } from 'react';
import {
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  StickyNote,
  Tag,
  Trash2,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import {
  ORDER_TYPES,
  type CartItem,
  type OrderType,
} from '../../types/pos';
import { formatRupiah } from '../../utils/currencyUtils';
import { handleTitleCaseChange } from '../../utils/textFormat';
import { ProductPlaceholder } from './ProductPlaceholder';

interface CartPanelProps {
  invoiceNumber: string;
  items: CartItem[];
  orderType: OrderType;
  discount: number;
  note: string;
  subtotal: number;
  serviceCharge?: number;
  tax: number;
  total: number;
  onRequestDiscountAuth: () => void;
  onOrderTypeChange: (type: OrderType) => void;
  onDiscountChange: (amount: number) => void;
  onNoteChange: (note: string) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onHoldOrder: () => void;
  onPayNow: () => void;
}

export function CartPanel({
  invoiceNumber,
  items,
  orderType,
  discount,
  note,
  subtotal,
  serviceCharge = 0,
  tax,
  total,
  onRequestDiscountAuth,
  onOrderTypeChange,
  onDiscountChange,
  onNoteChange,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onHoldOrder,
  onPayNow,
}: CartPanelProps) {
  const { settings } = useSettings();
  const [showNoteInput, setShowNoteInput] = useState(false);

  const isEmpty = items.length === 0;
  const clampedDiscount = Math.min(Math.max(0, discount), subtotal);
  const taxPercentLabel = settings.taxRate;

  useEffect(() => {
    if (isEmpty) {
      setShowNoteInput(false);
    }
  }, [isEmpty]);

  const handleDiscountButtonClick = () => {
    if (isEmpty) return;
    onRequestDiscountAuth();
  };

  const handleClearClick = () => {
    if (isEmpty) return;
    onClearCart();
  };

  return (
    <aside
      aria-label="Panel keranjang pesanan"
      className="w-full lg:w-[340px] xl:w-[380px] bg-white border-t lg:border-t-0 lg:border-l border-[#E9E4F5] flex flex-col shrink-0 lg:h-full lg:overflow-hidden"
    >
      {/* Header Keranjang */}
      <div className="px-4 pt-4 pb-3 border-b border-[#E9E4F5] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[15.5px] font-bold text-[#1F1633] truncate">
            Pesanan Saat Ini
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0">
            {invoiceNumber}
          </span>
        </div>
        <button
          type="button"
          onClick={handleClearClick}
          disabled={isEmpty}
          aria-label="Kosongkan keranjang"
          title="Kosongkan keranjang"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6B6080] hover:text-error hover:bg-error/10 disabled:opacity-40 disabled:pointer-events-none transition-colors shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Toggle Tipe Pesanan */}
      <div className="px-4 pt-3 pb-2.5 shrink-0">
        <div
          role="tablist"
          aria-label="Tipe pesanan"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5]"
        >
          {ORDER_TYPES.map((type) => {
            const active = orderType === type;
            return (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onOrderTypeChange(type)}
                className={`py-1.5 px-1.5 rounded-lg text-[11.5px] font-semibold leading-tight text-center transition-all duration-150 ${
                  active
                    ? 'bg-white text-[#5B21B6] shadow-sm border border-[#E9E4F5]'
                    : 'text-[#6B6080] hover:text-[#1F1633]'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>
      </div>

      {/* Daftar Item Keranjang */}
      <div className="flex-1 overflow-y-auto px-4 py-2 min-h-[140px]">
        {isEmpty ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-12 h-12 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center mb-3">
              <ShoppingBag className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <p className="text-sm font-medium text-[#6B6080] leading-relaxed">
              Belum ada item. Klik menu untuk mulai.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E9E4F5]/70">
            {items.map((item) => {
              const { product, qty, cartKey, variantSummary, itemNote } = item;
              const unitPrice = item.unitPrice ?? product.price;
              const lineTotal = unitPrice * qty;
              const detailText = [
                variantSummary?.trim(),
                itemNote?.trim(),
              ]
                .filter(Boolean)
                .join(' • ');

              return (
                <li key={cartKey} className="py-3 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[#E9E4F5]">
                    <ProductPlaceholder
                      name={product.name}
                      category={product.category}
                      imageUrl={product.imageUrl}
                      size="thumb"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[#1F1633] leading-snug truncate">
                        {product.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(cartKey)}
                        title="Hapus item"
                        aria-label={`Hapus ${product.name}`}
                        className="p-1 -mr-1 rounded-lg text-[#6B6080] hover:text-error hover:bg-error/10 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11.5px] text-[#6B6080] tabular-nums mt-0.5">
                      {formatRupiah(unitPrice)}/{product.unit}
                    </p>
                    {detailText && (
                      <p className="mt-1 inline-block max-w-full bg-[#F3E8FF] text-[#6D28D9] text-xs rounded-md px-2 py-0.5 leading-snug break-words">
                        {detailText}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold text-[#2E1065] tabular-nums">
                        {formatRupiah(lineTotal)}
                      </span>
                      <div className="inline-flex items-center gap-1 bg-[#F8F7FC] border border-[#E9E4F5] rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(cartKey, -1)}
                          aria-label={`Kurangi ${product.name}`}
                          className="w-6 h-6 rounded-md flex items-center justify-center text-[#5B21B6] hover:bg-[#F3E8FF] transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="min-w-[22px] text-center text-xs font-bold text-[#1F1633] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(cartKey, 1)}
                          aria-label={`Tambah ${product.name}`}
                          className="w-6 h-6 rounded-md flex items-center justify-center text-[#5B21B6] hover:bg-[#F3E8FF] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer Panel: Diskon/Catatan, Ringkasan, Metode Bayar, CTA */}
      <div className="px-4 pt-2.5 pb-4 border-t border-[#E9E4F5] bg-white space-y-3 shrink-0">
        {/* Baris Aksi + Diskon & + Catatan */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDiscountButtonClick}
            disabled={isEmpty}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none ${
              clampedDiscount > 0
                ? 'border-[#6D28D9] bg-[#F3E8FF]/60 text-[#5B21B6]'
                : 'border-[#E9E4F5] bg-white text-[#6B6080] hover:border-[#6D28D9]/40 hover:text-[#5B21B6]'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>{clampedDiscount > 0 ? 'Ubah Diskon' : '+ Diskon'}</span>
            <Lock className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowNoteInput((prev) => !prev)}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
              showNoteInput || note.trim().length > 0
                ? 'border-[#6D28D9] bg-[#F3E8FF]/60 text-[#5B21B6]'
                : 'border-[#E9E4F5] bg-white text-[#6B6080] hover:border-[#6D28D9]/40 hover:text-[#5B21B6]'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>{note.trim().length > 0 ? 'Catatan ✓' : '+ Catatan'}</span>
          </button>
        </div>

        {/* Badge Diskon Disetujui */}
        {clampedDiscount > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D1FAE5] bg-[#F3E8FF]/55 px-3 py-2 text-xs">
            <span className="font-semibold text-[#5B21B6] tabular-nums">
              Diskon disetujui: {formatRupiah(clampedDiscount)}
            </span>
            <button
              type="button"
              onClick={() => onDiscountChange(0)}
              className="font-bold text-[#BE123C] hover:text-[#9F1239] shrink-0"
            >
              Hapus
            </button>
          </div>
        )}

        {showNoteInput && (
          <input
            type="text"
            value={note}
            onChange={(e) => handleTitleCaseChange(e, onNoteChange)}
            placeholder="Catatan pesanan (opsional)..."
            aria-label="Catatan pesanan"
            className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3 py-2 text-xs text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
          />
        )}

        {/* Ringkasan Harga */}
        <div className="bg-[#F8F7FC] rounded-xl p-3.5 text-sm space-y-1.5">
          <div className="flex items-center justify-between text-[#6B6080]">
            <span>Subtotal</span>
            <span className="font-medium text-[#1F1633] tabular-nums">
              {formatRupiah(subtotal)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#6B6080]">
            <span>Diskon</span>
            <span className="font-medium text-[#1F1633] tabular-nums">
              {clampedDiscount > 0 ? `-${formatRupiah(clampedDiscount)}` : formatRupiah(0)}
            </span>
          </div>
          {settings.serviceChargeEnabled && serviceCharge > 0 && (
            <div className="flex items-center justify-between text-[#6B6080]">
              <span>Biaya Layanan ({settings.serviceChargeRate}%)</span>
              <span className="font-medium text-[#1F1633] tabular-nums">
                {formatRupiah(serviceCharge)}
              </span>
            </div>
          )}
          {settings.taxEnabled && (
            <div className="flex items-center justify-between text-[#6B6080]">
              <span>Pajak / PPN ({taxPercentLabel}%)</span>
              <span className="font-medium text-[#1F1633] tabular-nums">
                {formatRupiah(tax)}
              </span>
            </div>
          )}
          <div className="pt-2 mt-1 border-t border-[#E9E4F5] flex items-center justify-between">
            <span className="font-bold text-[#1F1633]">Total Bayar</span>
            <span className="text-lg font-extrabold text-[#2E1065] tabular-nums">
              {formatRupiah(total)}
            </span>
          </div>
        </div>

        {/* Tombol Bawah */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onHoldOrder}
            disabled={isEmpty}
            className="py-2.5 px-3 rounded-xl border border-[#E9E4F5] bg-white text-[#5B21B6] text-sm font-semibold hover:bg-[#F3E8FF]/50 hover:border-[#6D28D9]/50 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            Simpan/Tahan
          </button>
          <button
            type="button"
            onClick={onPayNow}
            disabled={isEmpty}
            className="py-2.5 px-3 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            Lanjut Bayar
          </button>
        </div>
      </div>
    </aside>
  );
}
