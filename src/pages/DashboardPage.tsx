import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApprovalRequestsCard } from '../components/supervisor/ApprovalRequestsCard';
import { useAuth } from '../context/AuthContext';
import { useShift } from '../context/ShiftContext';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  type CompletedOrder,
  type Product,
} from '../types/pos';
import { formatRupiah } from '../utils/currencyUtils';
import { getLocalDateKey, isSameLocalDate } from '../utils/orderNumber';
import {
  PRODUCTS_STORAGE_KEY,
  getExpiryTier,
  getProducts,
} from '../utils/stockService';

interface DashboardMenuCard {
  id: string;
  title: string;
  description: string;
  to: string;
  icon: LucideIcon;
}

const DASHBOARD_MENU_CARDS: readonly DashboardMenuCard[] = [
  {
    id: 'laporan',
    title: 'Laporan',
    description: 'Lihat omzet, laba rugi, dan rekap tutup shift kasir.',
    to: '/laporan',
    icon: BarChart3,
  },
  {
    id: 'pengaturan',
    title: 'Pengaturan',
    description: 'Atur printer thermal, struk, PPN, dan QRIS statis.',
    to: '/pengaturan',
    icon: Settings,
  },
];

function countStockAndExpiredAlerts(products: readonly Product[]): number {
  return products.filter(
    (product) =>
      product.stock <= product.minStock ||
      getExpiryTier(product.expiredAt, product.stock) !== null,
  ).length;
}

function readTodayPaidStats(todayKey: string): { revenue: number; count: number } {
  try {
    const raw = window.localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY);
    if (!raw) return { revenue: 0, count: 0 };
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return { revenue: 0, count: 0 };

    let revenue = 0;
    let count = 0;

    for (const entry of parsed as CompletedOrder[]) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.status !== 'paid') continue;
      if (!isSameLocalDate(entry.paidAt ?? entry.createdAt, todayKey)) continue;
      revenue += Number(entry.total) || 0;
      count += 1;
    }

    return { revenue, count };
  } catch {
    return { revenue: 0, count: 0 };
  }
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeShift } = useShift();

  const todayKey = getLocalDateKey();
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const { revenue: todayRevenue, count: todayOrdersCount } = useMemo(() => {
    void statsRefreshKey;
    return readTodayPaidStats(todayKey);
  }, [todayKey, statsRefreshKey]);
  const stockAlertCount = useMemo(() => {
    void statsRefreshKey;
    return countStockAndExpiredAlerts(getProducts());
  }, [statsRefreshKey]);

  const handleApprovalResolved = useCallback(() => {
    setStatsRefreshKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === COMPLETED_ORDERS_STORAGE_KEY ||
        event.key === PRODUCTS_STORAGE_KEY ||
        event.key === null
      ) {
        setStatsRefreshKey((prev) => prev + 1);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const userName = user?.displayLabel ?? 'Supervisor';

  return (
    <div className="font-sans space-y-6">
      {/* Header Ringkas */}
      <header>
        <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
          Halo, {userName}
        </h1>
        <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080]">
          Pilih menu manajemen untuk mengelola operasional toko.
        </p>
      </header>

      {/* Baris Ringkasan Mini */}
      <section
        aria-label="Ringkasan operasional hari ini"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* Omzet Hari Ini */}
        <div className="bg-white rounded-2xl border border-[#E9E4F5] p-4 space-y-1.5 shadow-sm">
          <p className="text-xs font-semibold text-[#6B6080]">Omzet Hari Ini</p>
          <p className="text-lg sm:text-xl font-extrabold text-[#2E1065] tabular-nums truncate">
            {formatRupiah(todayRevenue)}
          </p>
        </div>

        {/* Pesanan Hari Ini */}
        <div className="bg-white rounded-2xl border border-[#E9E4F5] p-4 space-y-1.5 shadow-sm">
          <p className="text-xs font-semibold text-[#6B6080]">Pesanan Hari Ini</p>
          <p className="text-lg sm:text-xl font-extrabold text-[#1F1633] tabular-nums">
            {todayOrdersCount}{' '}
            <span className="text-xs font-semibold text-[#6B6080]">transaksi</span>
          </p>
        </div>

        {/* Stok & Expired */}
        <div
          className={`bg-white rounded-2xl border p-4 space-y-1.5 shadow-sm ${
            stockAlertCount > 0 ? 'border-[#F59E0B]/50' : 'border-[#E9E4F5]'
          }`}
        >
          <p className="text-xs font-semibold text-[#6B6080]">Stok &amp; Expired</p>
          <div className="flex items-center gap-2">
            <p
              className={`text-lg sm:text-xl font-extrabold tabular-nums ${
                stockAlertCount > 0 ? 'text-[#B45309]' : 'text-[#1F1633]'
              }`}
            >
              {stockAlertCount}
            </p>
            {stockAlertCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold">
                Perlu cek
              </span>
            )}
          </div>
        </div>

        {/* Shift Kasir */}
        <div className="bg-white rounded-2xl border border-[#E9E4F5] p-4 space-y-1.5 shadow-sm">
          <p className="text-xs font-semibold text-[#6B6080]">Shift Kasir</p>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                activeShift ? 'bg-[#10B981]' : 'bg-[#9CA3AF]'
              }`}
            />
            <p className="text-sm sm:text-[15px] font-bold text-[#1F1633] truncate">
              {activeShift
                ? `${activeShift.cashierName} • ${activeShift.shiftName}`
                : 'Belum Dibuka'}
            </p>
          </div>
        </div>
      </section>

      {/* Kartu Permintaan Persetujuan Kasir */}
      <ApprovalRequestsCard onResolved={handleApprovalResolved} />

      {/* Grid 2 Card Menu Utama */}
      <section aria-label="Menu manajemen supervisor">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-6">
          {DASHBOARD_MENU_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => navigate(card.to)}
                className="group text-left bg-white rounded-2xl border border-[#E9E4F5] hover:border-[#6D28D9] p-6 flex flex-col gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors bg-[#F3E8FF] text-[#6D28D9]">
                    <Icon className="w-5 h-5" strokeWidth={2} />
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#6B6080]/70 group-hover:text-[#6D28D9] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                </div>

                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#1F1633]">{card.title}</h2>
                  <p className="text-[13px] text-[#6B6080] leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
