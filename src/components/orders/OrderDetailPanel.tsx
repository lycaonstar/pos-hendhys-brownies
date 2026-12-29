import {
  Clock,
  Lock,
  Play,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompletedOrder,
  HeldOrder,
  HeldOrderItem,
  OrderType,
  PaymentMethod,
} from '../../types/pos';
import type { ApprovalRequest } from '../../utils/approvalService';
import { formatRupiah } from '../../utils/currencyUtils';
import { getOrderDisplayLabel } from '../../utils/orderNumber';

export type OrderStatus = 'paid' | 'held' | 'voided';

export interface NormalizedOrder {
  id: string;
  invoice: string;
  status: OrderStatus;
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  items: HeldOrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paidAmount?: number;
  changeAmount?: number;
  referenceNo?: string;
  note?: string;
  cashierName: string;
  createdAt: string;
  paidAt?: string;
  heldAt?: string;
  shiftId?: string;
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
  sortTimestamp: number;
  rawCompleted?: CompletedOrder;
  rawHeld?: HeldOrder;
}

interface OrderDetailPanelProps {
  order: NormalizedOrder | null;
  canResumeHeld: boolean;
  pendingVoidRequest?: ApprovalRequest | null;
  onClose: () => void;
  onReprint: (order: NormalizedOrder) => void;
  onRequestVoid: (order: NormalizedOrder) => void;
  onResumeHeld: (order: NormalizedOrder) => void;
  onRequestCancelHeld: (order: NormalizedOrder) => void;
}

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

export function getPaymentMethodLabel(method: PaymentMethod): string {
  if (method === 'Kartu/EDC') return 'Kartu / EDC';
  return method;
}

function formatDetailDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const day = String(date.getDate()).padStart(2, '0');
  const month = ID_MONTHS_SHORT[date.getMonth()] ?? 'Jan';
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${minutes}`;
}

function StatusBadge({ status }: { status: OrderStatus }) {
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#059669]">
        Lunas
      </span>
    );
  }
  if (status === 'held') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#D97706]">
        Ditahan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFE4E6] text-[#BE123C]">
      Void
    </span>
  );
}

export function OrderDetailPanel({
  order,
  canResumeHeld,
  pendingVoidRequest = null,
  onClose,
  onReprint,
  onRequestVoid,
  onResumeHeld,
  onRequestCancelHeld,
}: OrderDetailPanelProps) {
  if (!order) {
    return (
      <aside className="hidden lg:flex lg:w-[360px] xl:w-[390px] bg-white border-l border-[#E9E4F5] flex-col shrink-0 items-center justify-center p-6 text-center">
        <p className="text-sm font-medium text-[#6B6080]">
          Pilih pesanan untuk melihat detail.
        </p>
      </aside>
    );
  }

  const orderLabel = getOrderDisplayLabel(order.invoice);
  const methodLabel = getPaymentMethodLabel(order.paymentMethod);
  const displayTime = order.paidAt ?? order.heldAt ?? order.createdAt;
  const paidAmount =
    typeof order.paidAmount === 'number' ? order.paidAmount : order.total;
  const changeAmount =
    typeof order.changeAmount === 'number'
      ? order.changeAmount
      : Math.max(0, paidAmount - order.total);
  const activeItems = order.items.filter((item) => !item.isVoided);
  const voidedItems = order.items.filter((item) => item.isVoided);

  return (
    <aside
      aria-label={`Detail ${orderLabel}`}
      className="fixed inset-0 z-40 lg:static lg:inset-auto lg:z-auto w-full lg:w-[360px] xl:w-[390px] bg-white border-l border-[#E9E4F5] flex flex-col shrink-0 shadow-2xl lg:shadow-none"
    >
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-[#E9E4F5] flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-[#1F1633] tracking-tight truncate">
            Detail {orderLabel}
          </h2>
          <div className="mt-1.5">
            <StatusBadge status={order.status} />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel detail"
          className="w-8 h-8 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-[#6B6080] hover:text-[#1F1633] flex items-center justify-center transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Konten Scrollable: Meta + Alasan Void + Rincian Menu */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Kotak Meta */}
        <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl p-4 grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-[11px] font-medium text-[#6B6080]">Waktu</p>
            <p className="mt-0.5 font-semibold text-[#1F1633] tabular-nums">
              {formatDetailDateTime(displayTime)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#6B6080]">Kasir</p>
            <p className="mt-0.5 font-semibold text-[#1F1633] truncate">
              {order.cashierName || '-'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#6B6080]">Tipe</p>
            <p className="mt-0.5 font-semibold text-[#1F1633]">
              {order.orderType}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#6B6080]">Pembayaran</p>
            {order.status === 'paid' && (
              <p className="mt-0.5 font-semibold text-[#059669]">
                {methodLabel} • Berhasil
              </p>
            )}
            {order.status === 'held' && (
              <p className="mt-0.5 font-semibold text-[#D97706]">
                Menunggu Pembayaran
              </p>
            )}
            {order.status === 'voided' && (
              <p className="mt-0.5 font-semibold text-[#BE123C]">
                Void
              </p>
            )}
          </div>
        </div>

        {/* Strip Alasan Void (jika status voided) */}
        {order.status === 'voided' && (
          <div className="rounded-xl bg-[#FFE4E6]/65 border border-[#FECDD3] px-3.5 py-2.5 text-xs text-[#BE123C] space-y-1">
            <p className="font-bold">
              Void Permanen • Tidak dapat diaktifkan kembali
            </p>
            {order.voidReason?.trim() && (
              <p>
                <span className="font-bold">Alasan: </span>
                <span>{order.voidReason.trim()}</span>
              </p>
            )}
            {(order.voidedBy?.trim() || order.voidedAt) && (
              <p className="text-[11px] text-[#BE123C]/85 tabular-nums">
                {order.voidedBy?.trim()
                  ? `Di-void oleh ${order.voidedBy.trim()}`
                  : 'Di-void'}
                {order.voidedAt && !Number.isNaN(new Date(order.voidedAt).getTime())
                  ? ` • ${formatDetailDateTime(order.voidedAt)}`
                  : ''}
              </p>
            )}
          </div>
        )}

        {/* Rincian Menu */}
        <div className="space-y-3">
          <p className="text-[11px] font-bold tracking-[0.08em] text-[#6B6080] uppercase">
            Rincian Menu
          </p>

          <div className="space-y-3">
            {activeItems.map((item, idx) => {
              const unitPrice = item.unitPrice ?? item.price;
              const itemSubtotal = unitPrice * item.qty;

              return (
                <div
                  key={item.cartKey ?? `${item.productId}-${idx}`}
                  className="flex items-start justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1F1633] leading-snug break-words">
                      <span className="tabular-nums">{item.qty}x</span> {item.name}
                    </p>
                    {item.variantSummary?.trim() && (
                      <p className="mt-0.5 text-xs text-[#6B6080] leading-snug break-words">
                        {item.variantSummary.trim()}
                      </p>
                    )}
                    {item.itemNote?.trim() && (
                      <p className="mt-0.5 text-xs text-[#6D28D9] italic leading-snug break-words">
                        Catatan: {item.itemNote.trim()}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                    {formatRupiah(itemSubtotal)}
                  </span>
                </div>
              );
            })}
          </div>

          {voidedItems.length > 0 && (
            <div className="mt-3 pt-3 border-t border-dashed border-[#FECDD3] space-y-2">
              <p className="text-[11px] font-semibold text-[#BE123C] tracking-[0.06em] uppercase">
                ITEM DI-VOID ({voidedItems.length})
              </p>
              <div className="space-y-2">
                {voidedItems.map((item, idx) => {
                  const unitPrice = item.unitPrice ?? item.price;
                  const itemSubtotal = unitPrice * item.qty;

                  return (
                    <div
                      key={item.cartKey ?? `void-${item.productId}-${idx}`}
                      className="rounded-xl bg-[#FFF1F2]/70 border border-[#FECDD3]/80 px-3 py-2 text-xs space-y-0.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold line-through text-[#6B6080] leading-snug break-words">
                          <span className="tabular-nums">{item.qty}x</span> {item.name}
                        </p>
                        <span className="shrink-0 font-semibold line-through text-[#6B6080] tabular-nums whitespace-nowrap">
                          {formatRupiah(itemSubtotal)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9F1239] leading-snug break-words">
                        Alasan: {item.voidReason?.trim() || '-'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {order.note?.trim() && (
            <div className="mt-2 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] px-3 py-2 text-xs text-[#6B6080]">
              <span className="font-semibold text-[#1F1633]">Catatan Pesanan: </span>
              <span>{order.note.trim()}</span>
            </div>
          )}
        </div>
      </div>

      {/* Ringkasan Bawah & Tombol Aksi */}
      <div className="px-5 py-4 border-t border-[#E9E4F5] bg-white space-y-4 shrink-0">
        <div className="space-y-1.5 text-sm">
          <div className="flex items-center justify-between gap-2 text-[#6B6080]">
            <span>Subtotal</span>
            <span className="font-semibold text-[#1F1633] tabular-nums">
              {formatRupiah(order.subtotal)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#6B6080]">
            <span>Diskon</span>
            <span className="font-semibold text-[#1F1633] tabular-nums">
              {formatRupiah(order.discount || 0)}
            </span>
          </div>
          {order.tax > 0 && (
            <div className="flex items-center justify-between gap-2 text-[#6B6080]">
              <span>PPN</span>
              <span className="font-semibold text-[#1F1633] tabular-nums">
                {formatRupiah(order.tax)}
              </span>
            </div>
          )}

          <div className="h-px bg-[#E9E4F5] my-2" />

          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#1F1633]">Total Bayar</span>
            <span className="text-lg font-extrabold text-[#6D28D9] tabular-nums">
              {formatRupiah(order.total)}
            </span>
          </div>

          {order.status === 'paid' && order.paymentMethod === 'Tunai' && (
            <div className="pt-1 space-y-1 text-xs text-[#6B6080]">
              <div className="flex items-center justify-between gap-2">
                <span>Diterima</span>
                <span className="font-semibold text-[#1F1633] tabular-nums">
                  {formatRupiah(paidAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Kembalian</span>
                <span className="font-semibold text-[#059669] tabular-nums">
                  {formatRupiah(changeAmount)}
                </span>
              </div>
            </div>
          )}

          {order.referenceNo && (
            <div className="pt-1 flex items-center justify-between gap-2 text-xs text-[#6B6080]">
              <span>No. Referensi</span>
              <span className="font-semibold text-[#1F1633] tabular-nums">
                {order.referenceNo}
              </span>
            </div>
          )}
        </div>

        {/* Tombol Aksi */}
        {order.status === 'paid' && (
          <div className="space-y-2.5">
            {pendingVoidRequest && (
              <div className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#B45309] text-xs font-semibold">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Menunggu persetujuan void Supervisor</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onReprint(order)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_18px_-6px_rgba(109,40,217,0.4)] active:scale-[0.99] transition-all"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>Cetak Ulang Struk</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestVoid(order)}
              className="w-full pt-1 pb-0.5 text-xs font-semibold text-[#BE123C] hover:text-[#9F1239] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {pendingVoidRequest ? (
                <Clock className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{pendingVoidRequest ? 'Lihat Status Void' : 'Void Transaksi'}</span>
            </button>
          </div>
        )}

        {order.status === 'held' && (
          <div className="space-y-2.5">
            {canResumeHeld && (
              <button
                type="button"
                onClick={() => onResumeHeld(order)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_18px_-6px_rgba(109,40,217,0.4)] active:scale-[0.99] transition-all"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span>Lanjutkan ke Kasir</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onRequestCancelHeld(order)}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Batalkan Pesanan</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
