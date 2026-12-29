import { useEffect, useMemo, useState } from 'react';
import { Clock, PackageOpen, Play, Trash2, X } from 'lucide-react';
import type { HeldOrder } from '../../types/pos';
import { formatOrderReference, getOrderDisplayLabel } from '../../utils/orderNumber';
import { ConfirmModal } from '../ui/ConfirmModal';

interface HeldOrdersModalProps {
  isOpen: boolean;
  heldOrders: HeldOrder[];
  hasActiveCartItems: boolean;
  onClose: () => void;
  onResume: (order: HeldOrder) => void;
  onDelete: (order: HeldOrder) => void;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function formatHeldTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function HeldOrdersModal({
  isOpen,
  heldOrders,
  hasActiveCartItems,
  onClose,
  onResume,
  onDelete,
}: HeldOrdersModalProps) {
  const [pendingConfirm, setPendingConfirm] = useState<{
    type: 'resume' | 'delete';
    order: HeldOrder;
  } | null>(null);

  const sortedHeldOrders = useMemo(
    () =>
      heldOrders
        .filter((item): item is HeldOrder => Boolean(item && typeof item === 'object' && item.invoice))
        .sort((a, b) => {
          const timeA = Date.parse(a.createdAt || '') || 0;
          const timeB = Date.parse(b.createdAt || '') || 0;
          return timeB - timeA;
        }),
    [heldOrders],
  );

  useEffect(() => {
    if (!isOpen) {
      setPendingConfirm(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || pendingConfirm) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pendingConfirm, onClose]);

  if (!isOpen) return null;

  const handleResumeClick = (order: HeldOrder) => {
    if (hasActiveCartItems) {
      setPendingConfirm({ type: 'resume', order });
      return;
    }
    onResume(order);
  };

  const handleDeleteClick = (order: HeldOrder) => {
    setPendingConfirm({ type: 'delete', order });
  };

  const handleConfirmAction = () => {
    if (!pendingConfirm) return;
    const { type, order } = pendingConfirm;
    setPendingConfirm(null);

    if (type === 'resume') {
      onResume(order);
      return;
    }

    onDelete(order);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F1633]/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="held-orders-title"
    >
      <div
        className="w-full max-w-xl max-h-[85vh] flex flex-col bg-white rounded-2xl border border-[#E9E4F5] shadow-[0_20px_50px_-15px_rgba(31,22,51,0.25)] overflow-hidden font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="px-5 py-4 border-b border-[#E9E4F5] flex items-center justify-between gap-3 shrink-0 bg-[#FCFBFF]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] border border-[#E9E4F5] flex items-center justify-center text-[#6D28D9] shrink-0">
              <Clock className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <h2
                id="held-orders-title"
                className="text-base font-bold text-[#1F1633] leading-tight"
              >
                Pesanan Ditahan
              </h2>
              <p className="text-xs text-[#6B6080] mt-0.5">
                {sortedHeldOrders.length > 0
                  ? `${sortedHeldOrders.length} pesanan siap dilanjutkan`
                  : 'Antrean pesanan yang disimpan sementara'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pesanan ditahan"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Daftar Pesanan */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#F8F7FC]/60">
          {sortedHeldOrders.length === 0 ? (
            <div className="py-12 px-6 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-dashed border-[#E9E4F5]">
              <div className="w-12 h-12 rounded-2xl bg-[#F3E8FF] flex items-center justify-center text-[#6D28D9] mb-3">
                <PackageOpen className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#1F1633]">
                Belum ada pesanan yang ditahan.
              </p>
            </div>
          ) : (
            sortedHeldOrders.map((order) => {
              const items = Array.isArray(order.items) ? order.items : [];
              const totalQty = items.reduce((sum, item) => sum + (item.qty || 0), 0);
              const computedTotal =
                order.total ||
                items.reduce(
                  (sum, item) => sum + (item.unitPrice ?? item.price) * (item.qty || 0),
                  0,
                );
              const visibleItems = items.slice(0, 3);
              const extraCount = Math.max(0, items.length - 3);

              return (
                <article
                  key={order.id || order.invoice}
                  className="bg-white rounded-2xl border border-[#E9E4F5] p-4 shadow-[0_2px_10px_-4px_rgba(31,22,51,0.06)] hover:border-[#6D28D9]/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#1F1633] tabular-nums">
                          {getOrderDisplayLabel(order.invoice)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#5B21B6] text-[11px] font-semibold">
                          {order.orderType}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#6B6080] mt-1">
                        {formatHeldTime(order.createdAt)}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[#1F1633] tabular-nums">
                        {formatRupiah(computedTotal)}
                      </p>
                      <p className="text-[11px] text-[#6B6080] tabular-nums mt-0.5">
                        {totalQty} item
                      </p>
                    </div>
                  </div>

                  {items.length > 0 && (
                    <ul className="mt-2.5 space-y-1 text-xs text-[#4A3F63] leading-relaxed">
                      {visibleItems.map((item, idx) => {
                        const unitPrice = item.unitPrice ?? item.price;
                        const itemSubtotal = unitPrice * (item.qty || 0);
                        const detail = [
                          item.variantSummary?.trim(),
                          item.itemNote?.trim(),
                        ]
                          .filter(Boolean)
                          .join(' • ');

                        return (
                          <li key={item.cartKey ?? `${item.productId}-${idx}`}>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="min-w-0 truncate">
                                {item.qty}x {item.name}
                              </span>
                              <span className="shrink-0 tabular-nums text-[#6B6080]">
                                {formatRupiah(itemSubtotal)}
                              </span>
                            </div>
                            {detail && (
                              <p className="text-[11px] text-[#6D28D9] truncate pl-3">
                                {detail}
                              </p>
                            )}
                          </li>
                        );
                      })}
                      {extraCount > 0 && (
                        <li className="text-[11px] text-[#6B6080]">
                          +{extraCount} item lainnya
                        </li>
                      )}
                    </ul>
                  )}

                  {order.note && order.note.trim() !== '' && (
                    <p className="mt-2 px-2.5 py-1.5 rounded-lg bg-[#F8F7FC] border border-[#E9E4F5] text-[11.5px] text-[#6B6080]">
                      Catatan: {order.note}
                    </p>
                  )}

                  <div className="mt-3.5 pt-3 border-t border-[#E9E4F5]/80 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteClick(order)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626]/75 hover:text-[#DC2626] transition-colors px-1.5 py-1 rounded-lg hover:bg-red-50/70"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Batalkan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleResumeClick(order)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-semibold shadow-sm transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Lanjutkan</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      <ConfirmModal
        open={pendingConfirm !== null}
        variant={pendingConfirm?.type === 'delete' ? 'danger' : 'primary'}
        title={
          pendingConfirm?.type === 'delete'
            ? 'Batalkan Pesanan?'
            : 'Ganti Keranjang Aktif?'
        }
        description={
          pendingConfirm?.type === 'delete'
            ? `${formatOrderReference(pendingConfirm.order.invoice)} yang ditahan akan dihapus permanen.`
            : `Item di keranjang sekarang akan diganti dengan ${formatOrderReference(pendingConfirm?.order.invoice)}.`
        }
        confirmLabel={
          pendingConfirm?.type === 'delete' ? 'Ya, Batalkan' : 'Ya, Lanjutkan'
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
