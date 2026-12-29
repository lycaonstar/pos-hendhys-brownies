import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Search } from 'lucide-react';
import {
  SupervisorPinModal,
  type SupervisorPinConfirmPayload,
} from '../components/auth/SupervisorPinModal';
import {
  OrderDetailPanel,
  getPaymentMethodLabel,
  type NormalizedOrder,
  type OrderStatus,
} from '../components/orders/OrderDetailPanel';
import { ReceiptModal } from '../components/pos/ReceiptModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  HELD_ORDERS_STORAGE_KEY,
  type CompletedOrder,
  type HeldOrder,
  type HeldOrderItem,
  type OrderType,
  type PaymentMethod,
} from '../types/pos';
import { APPROVAL_STORAGE_KEY, getPendingVoidRequest } from '../utils/approvalService';
import { formatRupiah } from '../utils/currencyUtils';
import {
  getLocalDateKey,
  getOrderDisplayLabel,
  reindexUnpaidOrders,
} from '../utils/orderNumber';
import { restoreStockForVoid } from '../utils/stockService';

type StatusTab = 'all' | 'paid' | 'held' | 'voided';
type DateRangeFilter = 'today' | '7days' | 'all';
type MethodFilter = 'all' | PaymentMethod;

const VOID_REASON_OPTIONS = [
  'Salah input pesanan',
  'Pelanggan minta refund',
  'Salah metode pembayaran',
  'Duplikat transaksi',
  'Lainnya...',
];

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

function safeReadArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function parseTimestamp(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeItems(items: unknown): HeldOrderItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((item) => {
      const price = Number(item.price) || 0;
      const unitPrice =
        item.unitPrice !== undefined && item.unitPrice !== null
          ? Number(item.unitPrice) || price
          : price;
      const qty = Math.max(0, Number(item.qty) || 0);
      return {
        productId: String(item.productId ?? ''),
        sku: String(item.sku ?? ''),
        name: String(item.name ?? 'Produk'),
        price,
        ...(item.costPrice !== undefined ? { costPrice: Number(item.costPrice) } : {}),
        unit: String(item.unit ?? 'pcs'),
        qty,
        subtotal:
          item.subtotal !== undefined ? Number(item.subtotal) || unitPrice * qty : unitPrice * qty,
        ...(item.cartKey ? { cartKey: String(item.cartKey) } : {}),
        unitPrice,
        ...(Array.isArray(item.selectedVariants)
          ? { selectedVariants: item.selectedVariants as HeldOrderItem['selectedVariants'] }
          : {}),
        ...(item.variantSummary ? { variantSummary: String(item.variantSummary) } : {}),
        ...(item.itemNote ? { itemNote: String(item.itemNote) } : {}),
      };
    });
}

function normalizeCompletedOrder(raw: CompletedOrder): NormalizedOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const status: OrderStatus = raw.status === 'voided' ? 'voided' : 'paid';
  const createdAt = raw.createdAt || raw.paidAt || new Date(0).toISOString();
  const displayTime = raw.paidAt || raw.createdAt || createdAt;
  const items = normalizeItems(raw.items);

  return {
    id: String(raw.id || raw.invoice || ''),
    invoice: String(raw.invoice || raw.id || '-'),
    status,
    orderType: (raw.orderType as OrderType) || 'Bawa Pulang',
    paymentMethod: (raw.paymentMethod as PaymentMethod) || 'Tunai',
    items,
    subtotal: Number(raw.subtotal) || 0,
    discount: Number(raw.discount) || 0,
    tax: Number(raw.tax) || 0,
    total: Number(raw.total) || 0,
    ...(typeof raw.paidAmount === 'number' ? { paidAmount: raw.paidAmount } : {}),
    ...(typeof raw.changeAmount === 'number' ? { changeAmount: raw.changeAmount } : {}),
    ...(raw.referenceNo ? { referenceNo: String(raw.referenceNo) } : {}),
    ...(raw.note ? { note: String(raw.note) } : {}),
    cashierName: String(raw.cashierName || '-'),
    createdAt,
    ...(raw.paidAt ? { paidAt: raw.paidAt } : {}),
    ...(raw.shiftId ? { shiftId: raw.shiftId } : {}),
    ...(raw.voidReason ? { voidReason: raw.voidReason } : {}),
    ...(raw.voidedAt ? { voidedAt: raw.voidedAt } : {}),
    ...(raw.voidedBy ? { voidedBy: raw.voidedBy } : {}),
    sortTimestamp: parseTimestamp(displayTime),
    rawCompleted: {
      ...raw,
      items,
      status,
    },
  };
}

function normalizeHeldOrder(raw: HeldOrder & { heldAt?: string }): NormalizedOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const createdAt = raw.createdAt || raw.heldAt || new Date(0).toISOString();
  const displayTime = raw.heldAt || raw.createdAt || createdAt;
  const items = normalizeItems(raw.items);

  return {
    id: String(raw.id || raw.invoice || ''),
    invoice: String(raw.invoice || raw.id || '-'),
    status: 'held',
    orderType: (raw.orderType as OrderType) || 'Bawa Pulang',
    paymentMethod: (raw.paymentMethod as PaymentMethod) || 'Tunai',
    items,
    subtotal: Number(raw.subtotal) || 0,
    discount: Number(raw.discount) || 0,
    tax: Number(raw.tax) || 0,
    total: Number(raw.total) || 0,
    ...(raw.note ? { note: String(raw.note) } : {}),
    cashierName: String(raw.cashierName || '-'),
    createdAt,
    ...(raw.heldAt ? { heldAt: raw.heldAt } : {}),
    sortTimestamp: parseTimestamp(displayTime),
    rawHeld: {
      ...raw,
      items,
      status: 'held',
    },
  };
}

function loadAllOrders(): NormalizedOrder[] {
  const completedRaw = safeReadArray<CompletedOrder>(COMPLETED_ORDERS_STORAGE_KEY);
  const heldRaw = safeReadArray<HeldOrder & { heldAt?: string }>(HELD_ORDERS_STORAGE_KEY);

  const normalizedCompleted = completedRaw
    .map(normalizeCompletedOrder)
    .filter((entry): entry is NormalizedOrder => entry !== null);

  const normalizedHeld = heldRaw
    .map(normalizeHeldOrder)
    .filter((entry): entry is NormalizedOrder => entry !== null);

  return [...normalizedHeld, ...normalizedCompleted].sort(
    (a, b) => b.sortTimestamp - a.sortTimestamp,
  );
}

function formatTodayLabel(): string {
  const now = new Date();
  const day = now.getDate();
  const month = ID_MONTHS_SHORT[now.getMonth()] ?? 'Jan';
  return `${day} ${month}`;
}

function formatOrderTime(iso: string, includeDate: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  if (!includeDate) return `${hours}:${minutes}`;
  const day = date.getDate();
  const month = ID_MONTHS_SHORT[date.getMonth()] ?? 'Jan';
  return `${day} ${month}, ${hours}:${minutes}`;
}

function isWithinLast7Days(timestamp: number): boolean {
  if (!timestamp) return false;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  return timestamp >= start.getTime();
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

function toReceiptOrder(order: NormalizedOrder): CompletedOrder {
  if (order.rawCompleted) return order.rawCompleted;
  return {
    id: order.id,
    invoice: order.invoice,
    status: order.status === 'voided' ? 'voided' : 'paid',
    orderType: order.orderType,
    paymentMethod: order.paymentMethod,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discount,
    tax: order.tax,
    total: order.total,
    paidAmount: order.paidAmount,
    changeAmount: order.changeAmount,
    referenceNo: order.referenceNo,
    note: order.note,
    cashierName: order.cashierName,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    shiftId: order.shiftId,
    voidReason: order.voidReason,
    voidedAt: order.voidedAt,
    voidedBy: order.voidedBy,
  };
}

export default function OrdersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [orders, setOrders] = useState<NormalizedOrder[]>(() => loadAllOrders());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('today');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('all');
  const [selectedOrderKey, setSelectedOrderKey] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const isDetailClosedRef = useRef(false);

  const [reprintOrder, setReprintOrder] = useState<CompletedOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<NormalizedOrder | null>(null);
  const [voidTarget, setVoidTarget] = useState<NormalizedOrder | null>(null);
  const [voidExistingRequestId, setVoidExistingRequestId] = useState<string | null>(null);
  const [approvalVersion, setApprovalVersion] = useState(0);

  const todayKey = getLocalDateKey();
  const todayLabel = useMemo(() => formatTodayLabel(), []);
  const isSupervisor = user?.role === 'supervisor';

  const getOrderKey = (order: NormalizedOrder) => `${order.status}:${order.id}:${order.invoice}`;

  const heldCount = useMemo(
    () => orders.filter((order) => order.status === 'held').length,
    [orders],
  );

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return orders.filter((order) => {
      if (statusTab !== 'all' && order.status !== statusTab) return false;

      if (methodFilter !== 'all') {
        if (order.status === 'held' || order.paymentMethod !== methodFilter) {
          return false;
        }
      }

      if (dateFilter === 'today') {
        const ts = order.paidAt ?? order.heldAt ?? order.createdAt;
        if (getLocalDateKey(new Date(ts)) !== todayKey) return false;
      } else if (dateFilter === '7days') {
        if (!isWithinLast7Days(order.sortTimestamp)) return false;
      }

      if (query) {
        const hay = `${order.invoice} ${order.id} ${order.cashierName}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }

      return true;
    });
  }, [orders, statusTab, methodFilter, dateFilter, searchQuery, todayKey]);

  useEffect(() => {
    if (filteredOrders.length === 0) {
      setSelectedOrderKey(null);
      setMobileDetailOpen(false);
      return;
    }

    if (isDetailClosedRef.current) {
      return;
    }

    const exists = selectedOrderKey
      ? filteredOrders.some((order) => getOrderKey(order) === selectedOrderKey)
      : false;

    if (!exists && typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSelectedOrderKey(getOrderKey(filteredOrders[0]));
    } else if (!exists && selectedOrderKey !== null) {
      setSelectedOrderKey(null);
      setMobileDetailOpen(false);
    }
  }, [filteredOrders, selectedOrderKey]);

  const selectedOrder = useMemo(() => {
    if (!selectedOrderKey) return null;
    return filteredOrders.find((order) => getOrderKey(order) === selectedOrderKey) ?? null;
  }, [filteredOrders, selectedOrderKey]);

  const pendingVoidRequest = useMemo(() => {
    void approvalVersion;
    if (!selectedOrder || selectedOrder.status !== 'paid' || !selectedOrder.id) return null;
    return getPendingVoidRequest(selectedOrder.id);
  }, [selectedOrder, approvalVersion]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === COMPLETED_ORDERS_STORAGE_KEY ||
        event.key === APPROVAL_STORAGE_KEY ||
        event.key === null
      ) {
        setOrders(loadAllOrders());
        setApprovalVersion((prev) => prev + 1);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleSelectOrder = (order: NormalizedOrder) => {
    isDetailClosedRef.current = false;
    setSelectedOrderKey(getOrderKey(order));
    setMobileDetailOpen(true);
  };

  const handleCloseDetail = () => {
    isDetailClosedRef.current = true;
    setMobileDetailOpen(false);
    setSelectedOrderKey(null);
  };

  const handleReprint = (order: NormalizedOrder) => {
    setReprintOrder(toReceiptOrder(order));
  };

  const handleRequestVoid = (order: NormalizedOrder) => {
    const existingPending = !isSupervisor && order.id ? getPendingVoidRequest(order.id) : null;
    setVoidExistingRequestId(existingPending?.id ?? null);
    setVoidTarget(order);
  };

  const handleConfirmVoid = ({ supervisorName, reason }: SupervisorPinConfirmPayload) => {
    if (!voidTarget) return;

    const targetLabel = getOrderDisplayLabel(voidTarget.invoice);

    if (isSupervisor) {
      const voidedAt = new Date().toISOString();
      const existingCompleted = safeReadArray<CompletedOrder>(COMPLETED_ORDERS_STORAGE_KEY);
      const targetOrder = existingCompleted.find((entry) =>
        voidTarget.id ? entry.id === voidTarget.id : entry.invoice === voidTarget.invoice,
      );
      const updatedCompleted = existingCompleted.map((entry) => {
        const isMatch = voidTarget.id
          ? entry.id === voidTarget.id
          : entry.invoice === voidTarget.invoice;
        if (!isMatch) return entry;
        return {
          ...entry,
          status: 'voided' as const,
          voidReason: reason,
          voidedAt,
          voidedBy: supervisorName,
        };
      });

      try {
        window.localStorage.setItem(
          COMPLETED_ORDERS_STORAGE_KEY,
          JSON.stringify(updatedCompleted),
        );
      } catch {
        // Abaikan error akses localStorage
      }

      if (targetOrder && targetOrder.status === 'paid' && targetOrder.items.length > 0) {
        restoreStockForVoid(
          targetOrder.items.map((item) => ({ productId: item.productId, qty: item.qty })),
          targetLabel,
          supervisorName,
        );
      }

      setOrders(loadAllOrders());
      setSelectedOrderKey(`voided:${voidTarget.id}:${voidTarget.invoice}`);
      setVoidTarget(null);
      setVoidExistingRequestId(null);
      setApprovalVersion((prev) => prev + 1);
      showToast(`Pesanan ${targetLabel} berhasil di-void.`, 'success');
      return;
    }

    setOrders(loadAllOrders());
    setSelectedOrderKey(`voided:${voidTarget.id}:${voidTarget.invoice}`);
    setVoidTarget(null);
    setVoidExistingRequestId(null);
    setApprovalVersion((prev) => prev + 1);
    showToast(`Pesanan ${targetLabel} berhasil di-void atas persetujuan Supervisor.`, 'success');
  };

  const handleResumeHeld = (order: NormalizedOrder) => {
    navigate('/kasir', { state: { resumeOrderId: order.id } });
  };

  const handleConfirmCancelHeld = () => {
    if (!cancelTarget) return;

    const cancelledLabel = getOrderDisplayLabel(cancelTarget.invoice);
    const currentDateKey = getLocalDateKey();
    const existingHeld = safeReadArray<HeldOrder>(HELD_ORDERS_STORAGE_KEY);
    const remainingOrders = existingHeld.filter((entry) =>
      cancelTarget.id ? entry.id !== cancelTarget.id : entry.invoice !== cancelTarget.invoice,
    );
    const { heldOrders: reindexedOrders } = reindexUnpaidOrders(
      currentDateKey,
      remainingOrders,
    );

    try {
      window.localStorage.setItem(HELD_ORDERS_STORAGE_KEY, JSON.stringify(reindexedOrders));
    } catch {
      // Abaikan error akses localStorage
    }

    setOrders(loadAllOrders());
    setCancelTarget(null);
    setSelectedOrderKey(null);
    setMobileDetailOpen(false);
    showToast(
      `Pesanan ${cancelledLabel} dibatalkan. Nomor antrean otomatis disesuaikan.`,
      'success',
    );
  };

  const content = (
    <>
      {/* Area Daftar Kiri / Tengah */}
      <section className="flex-1 flex flex-col min-w-0 bg-[#F8F7FC] p-4 sm:p-5 lg:p-6 gap-4 overflow-hidden">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
              Daftar Pesanan
            </h1>
            <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
              Pantau transaksi selesai, pesanan ditahan, dan riwayat void
            </p>
          </div>

          <div className="relative w-full md:w-72 lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-[#6B6080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari no. pesanan atau nama kasir..."
              aria-label="Cari no. pesanan atau nama kasir"
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#E9E4F5] text-xs lg:text-sm text-[#1F1633] placeholder:text-[#6B6080]/80 focus:outline-none focus:border-[#6D28D9] transition-colors shadow-sm"
            />
          </div>
        </div>

        {/* Baris Filter */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 shrink-0">
          {/* Segmented Tab Pil */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-[#E9E4F5] shadow-sm w-fit">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'paid', label: 'Selesai' },
                { id: 'held', label: `Ditahan (${heldCount})`, dot: true },
                { id: 'voided', label: 'Void' },
              ] as const
            ).map((tab) => {
              const active = statusTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm'
                      : 'text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60'
                  }`}
                >
                  {'dot' in tab && tab.dot && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        active ? 'bg-[#FEF3C7]' : 'bg-[#D97706]'
                      }`}
                    />
                  )}
                  <span className="tabular-nums">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dropdown Filter Tanggal & Metode */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative inline-flex items-center">
              <Calendar className="w-3.5 h-3.5 text-[#6D28D9] absolute left-3 pointer-events-none" />
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as DateRangeFilter)}
                aria-label="Filter tanggal pesanan"
                className="pl-8 pr-7 py-2 rounded-xl bg-white border border-[#E9E4F5] text-xs font-semibold text-[#1F1633] focus:outline-none focus:border-[#6D28D9] cursor-pointer shadow-sm"
              >
                <option value="today">Hari Ini • {todayLabel}</option>
                <option value="7days">7 Hari Terakhir</option>
                <option value="all">Semua Tanggal</option>
              </select>
            </div>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as MethodFilter)}
              aria-label="Filter metode pembayaran"
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E9E4F5] text-xs font-semibold text-[#1F1633] focus:outline-none focus:border-[#6D28D9] cursor-pointer shadow-sm"
            >
              <option value="all">Semua Metode</option>
              <option value="Tunai">Tunai</option>
              <option value="QRIS">QRIS</option>
              <option value="Kartu/EDC">Kartu / EDC</option>
            </select>
          </div>
        </div>

        {/* Tabel Pesanan */}
        <div className="flex-1 overflow-auto bg-white rounded-2xl border border-[#E9E4F5] shadow-sm min-h-[260px]">
          {filteredOrders.length === 0 ? (
            <div className="h-full min-h-[240px] flex items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-[#6B6080]">
                Belum ada pesanan untuk filter ini.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B6080]">
                  <th className="py-3 px-4">No. Pesanan</th>
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Tipe</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredOrders.map((order) => {
                  const key = getOrderKey(order);
                  const isSelected = selectedOrderKey === key;
                  const displayTime = order.paidAt ?? order.heldAt ?? order.createdAt;
                  const methodText =
                    order.status === 'held' ? '-' : getPaymentMethodLabel(order.paymentMethod);

                  return (
                    <tr
                      key={key}
                      onClick={() => handleSelectOrder(order)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#F3E8FF]/60 border-l-4 border-[#6D28D9]'
                          : 'border-l-4 border-transparent hover:bg-[#F8F7FC]'
                      }`}
                    >
                      <td
                        className={`py-3.5 px-4 whitespace-nowrap ${
                          isSelected
                            ? 'font-bold text-[#6D28D9]'
                            : 'font-semibold text-[#1F1633]'
                        }`}
                      >
                        {getOrderDisplayLabel(order.invoice)}
                      </td>
                      <td className="py-3.5 px-4 text-[#6B6080] tabular-nums whitespace-nowrap">
                        {formatOrderTime(displayTime, dateFilter !== 'today')}
                      </td>
                      <td className="py-3.5 px-4 text-[#1F1633] whitespace-nowrap">
                        {order.orderType}
                      </td>
                      <td className="py-3.5 px-4 text-[#6B6080] whitespace-nowrap">
                        {methodText}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#1F1633] tabular-nums whitespace-nowrap">
                        {formatRupiah(order.total)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={order.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Panel Detail Kanan (disembunyikan saat tidak ada pesanan dipilih agar tabel melebar penuh) */}
      {selectedOrder && (
        <div className={mobileDetailOpen ? 'block' : 'hidden lg:flex'}>
          <OrderDetailPanel
            order={selectedOrder}
            canResumeHeld={user?.role === 'cashier'}
            pendingVoidRequest={pendingVoidRequest}
            onClose={handleCloseDetail}
            onReprint={handleReprint}
            onRequestVoid={handleRequestVoid}
            onResumeHeld={handleResumeHeld}
            onRequestCancelHeld={(order) => setCancelTarget(order)}
          />
        </div>
      )}

      {/* Modal Cetak Ulang Struk */}
      <ReceiptModal
        open={reprintOrder !== null}
        order={reprintOrder}
        onClose={() => setReprintOrder(null)}
        closeAfterPrint={false}
        printLabel="Cetak Ulang Struk"
      />

      {/* Modal Konfirmasi Batalkan Pesanan Ditahan */}
      <ConfirmModal
        open={cancelTarget !== null}
        variant="danger"
        title="Batalkan Pesanan?"
        description={`Pesanan ditahan ${
          cancelTarget ? getOrderDisplayLabel(cancelTarget.invoice) : ''
        } akan dihapus permanen.`}
        confirmLabel="Ya, Batalkan"
        onConfirm={handleConfirmCancelHeld}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Modal Persetujuan Supervisor Void Transaksi Lunas */}
      <SupervisorPinModal
        open={voidTarget !== null}
        requestType="void"
        orderId={voidTarget?.id}
        orderLabel={voidTarget ? getOrderDisplayLabel(voidTarget.invoice) : ''}
        orderTotal={voidTarget?.total ?? 0}
        existingRequestId={voidExistingRequestId}
        subtitle={
          voidTarget
            ? isSupervisor
              ? `Transaksi ${getOrderDisplayLabel(voidTarget.invoice)} sudah lunas (${formatRupiah(voidTarget.total)}). Pilih alasan untuk melakukan void.`
              : `Ajukan permintaan void untuk ${getOrderDisplayLabel(voidTarget.invoice)} (${formatRupiah(voidTarget.total)}). Transaksi akan di-void setelah disetujui Supervisor.`
            : ''
        }
        helperPill="Draft & pesanan ditahan tidak butuh persetujuan"
        requireReason
        reasonOptions={VOID_REASON_OPTIONS}
        skipPin={isSupervisor}
        confirmLabel={isSupervisor ? 'Konfirmasi Void' : 'Kirim Permintaan Void'}
        onConfirm={handleConfirmVoid}
        onCancel={() => {
          setVoidTarget(null);
          setVoidExistingRequestId(null);
        }}
        onRequestSubmitted={() => setApprovalVersion((prev) => prev + 1)}
      />
    </>
  );

  if (isSupervisor) {
    return (
      <div className="flex-1 flex flex-col lg:flex-row rounded-2xl border border-[#E9E4F5] bg-[#F8F7FC] overflow-hidden lg:h-[calc(100dvh-8rem)]">
        {content}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden">
      {content}
    </div>
  );
}
