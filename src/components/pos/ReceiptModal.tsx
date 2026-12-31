import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { STORE_INSTAGRAM } from '../../config/storeConfig';
import { useSettings } from '../../context/SettingsContext';
import type { CompletedOrder, PaymentMethod } from '../../types/pos';
import type { StoreSettings } from '../../types/settings';
import { formatRupiah, formatRupiahNumber } from '../../utils/currencyUtils';
import { getOrderDisplayLabel } from '../../utils/orderNumber';

interface ReceiptModalProps {
  open: boolean;
  order: CompletedOrder | null;
  onClose: () => void;
  closeAfterPrint?: boolean;
  printLabel?: string;
}

function getPaymentMethodLabel(method: PaymentMethod): string {
  if (method === 'Kartu/EDC') return 'Kartu / EDC';
  return method;
}

function formatReceiptDateTime(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const day = String(safeDate.getDate()).padStart(2, '0');
  const month = String(safeDate.getMonth() + 1).padStart(2, '0');
  const year = safeDate.getFullYear();
  const hours = String(safeDate.getHours()).padStart(2, '0');
  const minutes = String(safeDate.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

interface ReceiptContentProps {
  order: CompletedOrder;
  settings: StoreSettings;
  orderLabel: string;
  methodLabel: string;
  dateTimeText: string;
  paidAmount: number;
  changeAmount: number;
  isPrint?: boolean;
}

function ReceiptContent({
  order,
  settings,
  orderLabel,
  methodLabel,
  dateTimeText,
  paidAmount,
  changeAmount,
  isPrint = false,
}: ReceiptContentProps) {
  const mutedClass = isPrint ? 'text-black' : 'text-gray-600';
  const dashedBorder = isPrint ? 'border-black' : 'border-gray-300';
  const activeItems = order.items.filter((item) => !item.isVoided);

  return (
    <>
      {/* Header Toko */}
      <div className="flex flex-col items-center text-center">
        {settings.showLogoOnReceipt && (
          <div
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-sm font-bold mb-1.5 ${
              isPrint ? 'border-black' : 'border-[#1F1633]'
            }`}
          >
            H
          </div>
        )}
        <p className="font-bold text-[12px] tracking-wide">
          {settings.storeName.trim() || "HENDHY'S BROWNIES"}
        </p>
        {settings.storeAddress.trim() && (
          <p className={`text-[10.5px] break-words ${mutedClass}`}>
            {settings.storeAddress.trim()}
          </p>
        )}
        {settings.storePhone.trim() && (
          <p className={`text-[10.5px] ${mutedClass}`}>{settings.storePhone.trim()}</p>
        )}
      </div>

      <div className={`border-t border-dashed ${dashedBorder} my-2.5`} />

      {/* Meta Transaksi */}
      <div className="space-y-0.5 text-[10.5px]">
        <div className="flex items-center justify-between gap-2">
          <span>No: {orderLabel}</span>
          <span className="truncate max-w-[130px]">Kasir: {order.cashierName}</span>
        </div>
        <div>Tgl: {dateTimeText}</div>
        <div>Tipe: {order.orderType}</div>
        {order.referenceNo && <div>Ref: {order.referenceNo}</div>}
      </div>

      <div className={`border-t border-dashed ${dashedBorder} my-2.5`} />

      {/* Daftar Item */}
      <div className="space-y-1.5">
        {activeItems.map((item, idx) => {
          const unitPrice = item.unitPrice ?? item.price;
          const itemSubtotal = unitPrice * item.qty;
          const detail = [item.variantSummary?.trim(), item.itemNote?.trim()]
            .filter(Boolean)
            .join(' • ');

          return (
            <div key={item.cartKey ?? `${item.productId}-${idx}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words">
                  {item.qty}x {item.name}
                </span>
                <span className="shrink-0 text-right">
                  {formatRupiahNumber(itemSubtotal)}
                </span>
              </div>
              {detail && (
                <p className={`text-[9.5px] leading-snug break-words pl-2 ${mutedClass}`}>
                  {detail}
                </p>
              )}
            </div>
          );
        })}
        {order.note?.trim() && (
          <p className={`pt-1 text-[10px] italic break-words ${mutedClass}`}>
            Catatan: {order.note.trim()}
          </p>
        )}
      </div>

      <div className={`border-t border-dashed ${dashedBorder} my-2.5`} />

      {/* Ringkasan Total */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span>Subtotal</span>
          <span>{formatRupiahNumber(order.subtotal)}</span>
        </div>
        {order.discount > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span>Diskon</span>
            <span>-{formatRupiahNumber(order.discount)}</span>
          </div>
        )}
        {(order.serviceCharge ?? 0) > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span>Biaya Layanan</span>
            <span>{formatRupiahNumber(order.serviceCharge ?? 0)}</span>
          </div>
        )}
        {order.tax > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span>PPN</span>
            <span>{formatRupiahNumber(order.tax)}</span>
          </div>
        )}

        <div className={`border-t ${dashedBorder} my-1.5`} />

        <div className="flex items-center justify-between gap-2 font-bold text-[12px]">
          <span>TOTAL</span>
          <span>{formatRupiahNumber(order.total)}</span>
        </div>

        {order.paymentMethod === 'Tunai' ? (
          <>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span>Tunai</span>
              <span>{formatRupiahNumber(paidAmount)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Kembalian</span>
              <span>{formatRupiahNumber(changeAmount)}</span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span>{methodLabel}</span>
            <span>{formatRupiahNumber(order.total)}</span>
          </div>
        )}
      </div>

      <div className={`border-t border-dashed ${dashedBorder} my-2.5`} />

      {/* Footer */}
      <div className={`text-center space-y-0.5 text-[10.5px] ${mutedClass}`}>
        {order.paymentMethod === 'QRIS' && settings.paymentMethods.qris.merchantName.trim() && (
          <p className="break-words">
            Merchant QRIS: {settings.paymentMethods.qris.merchantName.trim()}
          </p>
        )}
        {order.paymentMethod === 'Kartu/EDC' && settings.paymentMethods.card.bankInfo.trim() && (
          <p className="break-words">
            {settings.paymentMethods.card.bankInfo.trim()}
          </p>
        )}
        {order.paymentMethod === 'Tunai' && settings.paymentMethods.cash.note.trim() && (
          <p className="break-words">{settings.paymentMethods.cash.note.trim()}</p>
        )}
        {order.paymentMethod === 'Kartu/EDC' && settings.paymentMethods.card.note.trim() && (
          <p className="break-words">{settings.paymentMethods.card.note.trim()}</p>
        )}
        {settings.receiptFooter.trim() && (
          <p className="break-words">{settings.receiptFooter.trim()}</p>
        )}
        <p>IG: {STORE_INSTAGRAM}</p>
      </div>
    </>
  );
}

export function ReceiptModal({
  open,
  order,
  onClose,
  closeAfterPrint = false,
  printLabel = 'Cetak Struk',
}: ReceiptModalProps) {
  const { settings } = useSettings();
  const didCloseRef = useRef(false);
  const autoPrintedOrderRef = useRef<string | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const safeClose = useCallback(() => {
    if (didCloseRef.current) return;
    didCloseRef.current = true;
    onClose();
  }, [onClose]);

  const clearAfterPrintListener = useCallback(() => {
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  const handlePrint = useCallback(() => {
    if (closeAfterPrint) {
      clearAfterPrintListener();
      const finishAndClose = () => {
        afterPrintCleanupRef.current = null;
        safeClose();
      };
      window.addEventListener('afterprint', finishAndClose, { once: true });
      afterPrintCleanupRef.current = () => {
        window.removeEventListener('afterprint', finishAndClose);
      };
    }
    window.print();
  }, [clearAfterPrintListener, closeAfterPrint, safeClose]);

  useEffect(() => {
    if (open) {
      didCloseRef.current = false;
    } else {
      clearAfterPrintListener();
    }
    return () => {
      clearAfterPrintListener();
    };
  }, [open, order?.id, clearAfterPrintListener]);

  useEffect(() => {
    if (!open || !order || !settings.autoPrintReceipt) return;
    const key = order.id || order.invoice;
    if (autoPrintedOrderRef.current === key) return;
    autoPrintedOrderRef.current = key;
    const timer = window.setTimeout(() => {
      handlePrint();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [open, order, settings.autoPrintReceipt, handlePrint]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      safeClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, safeClose]);

  if (!open || !order) return null;

  const orderLabel = getOrderDisplayLabel(order.invoice);
  const methodLabel = getPaymentMethodLabel(order.paymentMethod);
  const dateTimeText = formatReceiptDateTime(order.paidAt ?? order.createdAt);
  const paidAmount =
    typeof order.paidAmount === 'number' ? order.paidAmount : order.total;
  const changeAmount =
    typeof order.changeAmount === 'number'
      ? order.changeAmount
      : Math.max(0, paidAmount - order.total);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      className="fixed inset-0 z-[65] bg-[#1F1633]/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto font-sans"
    >
      <div className="relative w-full max-w-[780px] max-h-[92dvh] overflow-y-auto rounded-[20px] p-6 md:p-8 shadow-2xl bg-white grid grid-cols-1 md:grid-cols-12 gap-6 my-auto">
        <button
          type="button"
          onClick={safeClose}
          aria-label="Tutup"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC] transition-colors"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>

        {/* Kolom Kiri: Status Sukses, Ringkasan & Aksi */}
        <div className="md:col-span-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex flex-col items-start gap-3">
              <div className="w-14 h-14 rounded-full bg-[#D1FAE5] text-[#059669] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" strokeWidth={2.2} />
              </div>
              <div>
                <h2
                  id="receipt-modal-title"
                  className="text-2xl font-extrabold text-[#1F1633] tracking-tight"
                >
                  Pembayaran Berhasil!
                </h2>
                <p className="mt-1 text-sm text-[#6B6080]">
                  Transaksi <span className="font-semibold text-[#1F1633]">{orderLabel}</span> telah tercatat.
                </p>
              </div>
            </div>

            <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-2xl p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#6B6080]">Metode</span>
                <span className="font-semibold text-[#1F1633]">{methodLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#6B6080]">Total Bayar</span>
                <span className="font-bold text-[#2E1065] tabular-nums">
                  {formatRupiah(order.total)}
                </span>
              </div>

              {order.paymentMethod === 'Tunai' && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#6B6080]">Diterima</span>
                    <span className="font-semibold text-[#1F1633] tabular-nums">
                      {formatRupiah(paidAmount)}
                    </span>
                  </div>
                  <div className="h-px bg-[#E9E4F5]" />
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#1F1633]">Kembalian</span>
                    <span className="font-extrabold text-[#059669] tabular-nums">
                      {formatRupiah(changeAmount)}
                    </span>
                  </div>
                </>
              )}

              {order.paymentMethod === 'Kartu/EDC' && order.referenceNo && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#6B6080]">No. Referensi</span>
                  <span className="font-semibold text-[#1F1633] tabular-nums">
                    {order.referenceNo}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={handlePrint}
              className="w-full py-3 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{printLabel}</span>
            </button>
          </div>
        </div>

        {/* Kolom Kanan: Preview Kertas Struk Thermal */}
        <div className="md:col-span-6 bg-[#F8F7FC] border border-[#E9E4F5] rounded-2xl p-5 flex items-start justify-center">
          <div
            data-paper-width={settings.paperWidthMm}
            className={`receipt-zig-zag bg-white w-full shadow-sm px-5 pt-5 pb-7 font-mono text-[11px] leading-relaxed text-[#1F1633] tabular-nums relative ${
              settings.paperWidthMm === 58 ? 'max-w-[230px]' : 'max-w-[300px]'
            }`}
          >
            <ReceiptContent
              order={order}
              settings={settings}
              orderLabel={orderLabel}
              methodLabel={methodLabel}
              dateTimeText={dateTimeText}
              paidAmount={paidAmount}
              changeAmount={changeAmount}
            />
          </div>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className="print-only-receipt hidden print:block"
            data-paper-width={settings.paperWidthMm}
          >
            <div className="font-mono text-[11px] leading-relaxed text-black tabular-nums">
              <ReceiptContent
                order={order}
                settings={settings}
                orderLabel={orderLabel}
                methodLabel={methodLabel}
                dateTimeText={dateTimeText}
                paidAmount={paidAmount}
                changeAmount={changeAmount}
                isPrint
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
