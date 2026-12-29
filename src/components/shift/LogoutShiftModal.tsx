import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, LogOut, Power, ShieldCheck, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SHOW_PROFIT_IN_SHIFT_REPORT } from '../../config/storeConfig';
import { useAuth } from '../../context/AuthContext';
import { usePwa } from '../../context/PwaContext';
import { useShift } from '../../context/ShiftContext';
import { useToast } from '../../context/ToastContext';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  HELD_ORDERS_STORAGE_KEY,
  type CompletedOrder,
} from '../../types/pos';
import type { ShiftCloseSummary } from '../../types/shift';
import {
  formatRupiah,
  formatRupiahNumber,
  parseDigitsToNumber,
} from '../../utils/currencyUtils';
import { getLocalDateKey, isSameLocalDate } from '../../utils/orderNumber';
import { formatTimeHm } from '../../utils/shiftUtils';

type EndSessionMode = 'lock' | 'close';

interface LogoutShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function readTodayCompletedOrders(todayKey: string): CompletedOrder[] {
  try {
    const raw = window.localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as CompletedOrder[]).filter(
      (order) =>
        order &&
        typeof order === 'object' &&
        isSameLocalDate(order.paidAt ?? order.createdAt, todayKey),
    );
  } catch {
    return [];
  }
}

function readHeldOrdersCount(): number {
  try {
    const raw = window.localStorage.getItem(HELD_ORDERS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function computeShiftSummary(todayKey: string): ShiftCloseSummary {
  const allTodayOrders = readTodayCompletedOrders(todayKey);
  const completedOrders = allTodayOrders.filter((order) => order.status !== 'voided');
  const voidedOrders = allTodayOrders.filter((order) => order.status === 'voided');
  const heldOrdersCount = readHeldOrdersCount();

  const voidedOrdersCount = voidedOrders.length;
  const voidedTotal = voidedOrders.reduce(
    (sum, order) => sum + (Number(order.total) || 0),
    0,
  );

  let itemsSoldCount = 0;
  let cashTotal = 0;
  let qrisTotal = 0;
  let edcTotal = 0;
  let grossSales = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let netSales = 0;
  let totalCost = 0;
  let totalItemCountForCost = 0;
  let hasAllCostPrices = true;

  for (const order of completedOrders) {
    const orderTotal = Number(order.total) || 0;
    const orderSubtotal = Number(order.subtotal) || orderTotal;
    const orderDiscount = Number(order.discount) || 0;
    const orderTax = Number(order.tax) || 0;

    grossSales += orderSubtotal;
    totalDiscount += orderDiscount;
    totalTax += orderTax;
    netSales += orderTotal;

    if (order.paymentMethod === 'Tunai') {
      cashTotal += orderTotal;
    } else if (order.paymentMethod === 'QRIS') {
      qrisTotal += orderTotal;
    } else if (order.paymentMethod === 'Kartu/EDC') {
      edcTotal += orderTotal;
    }

    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      const qty = Number(item.qty) || 0;
      itemsSoldCount += qty;
      totalItemCountForCost += 1;

      if (typeof item.costPrice === 'number' && Number.isFinite(item.costPrice)) {
        totalCost += item.costPrice * qty;
      } else {
        hasAllCostPrices = false;
      }
    }
  }

  const canComputeProfit = totalItemCountForCost > 0 && hasAllCostPrices;
  const grossProfit = canComputeProfit ? Math.max(0, netSales - totalTax) - totalCost : undefined;

  return {
    paidOrdersCount: completedOrders.length,
    voidedOrdersCount,
    voidedTotal,
    itemsSoldCount,
    heldOrdersCount,
    cashTotal,
    qrisTotal,
    edcTotal,
    grossSales,
    totalDiscount,
    totalTax,
    netSales,
    subtotal: grossSales,
    discount: totalDiscount,
    tax: totalTax,
    totalSales: netSales,
    hasAllCostPrices: canComputeProfit,
    ...(grossProfit !== undefined ? { grossProfit } : {}),
  };
}

export function LogoutShiftModal({ isOpen, onClose }: LogoutShiftModalProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { isStandalone, isKioskMode, quitApp } = usePwa();
  const { activeShift, closeShift } = useShift();
  const { showToast } = useToast();

  const canQuitDesktopApp = isKioskMode || isStandalone;

  const [mode, setMode] = useState<EndSessionMode>('close');
  const [actualCash, setActualCash] = useState<number | null>(null);

  const isSupervisor = user?.role === 'supervisor';
  const showCashierCloseShift = Boolean(user?.role === 'cashier' && activeShift);

  const todayKey = useMemo(() => (isOpen ? getLocalDateKey() : ''), [isOpen]);
  const summary = useMemo(
    () =>
      isOpen && showCashierCloseShift
        ? computeShiftSummary(todayKey)
        : computeShiftSummary(''),
    [isOpen, showCashierCloseShift, todayKey],
  );
  const effectiveCashSales = showCashierCloseShift && activeShift
    ? activeShift.cashSales || summary.cashTotal
    : 0;

  useEffect(() => {
    if (!isOpen) return;
    setMode('close');
    if (showCashierCloseShift && activeShift) {
      const latestSummary = computeShiftSummary(getLocalDateKey());
      const latestCashSales = activeShift.cashSales || latestSummary.cashTotal;
      setActualCash(activeShift.openingCash + latestCashSales);
    } else {
      setActualCash(null);
    }
  }, [isOpen, showCashierCloseShift, activeShift]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  // Cabang B: Modal ringkas untuk Supervisor (baik ada shift aktif maupun tidak) atau Kasir sebelum buka shift
  if (isSupervisor || !activeShift) {
    const handleSimpleLogout = () => {
      logout();
      onClose();
      showToast('Anda telah keluar dari sesi.', 'info', 2500);
      navigate('/login', { replace: true });
    };

    const handleLogoutAndQuit = () => {
      logout();
      onClose();
      quitApp();
    };

    const descriptionText = isSupervisor
      ? activeShift
        ? 'Anda akan kembali ke layar login. Shift kasir yang sedang berjalan tetap aktif dan tidak terpengaruh.'
        : 'Anda akan kembali ke layar login.'
      : `${user.displayLabel} • Anda belum membuka shift aktif. Kembali ke layar PIN?`;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="simple-logout-title"
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[#1F1633]/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-[380px] bg-crisp-white rounded-[20px] p-6 sm:p-7 border border-subtle-divider shadow-[0_24px_60px_-15px_rgba(31,22,51,0.22)] flex flex-col gap-5"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-purple hover:text-charcoal-purple hover:bg-lavender-mist transition-colors duration-100"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center text-center gap-3 pt-1">
            <div className="w-[52px] h-[52px] rounded-full bg-primary-soft border border-champagne-gold flex items-center justify-center">
              {isSupervisor ? (
                <ShieldCheck className="w-6 h-6 text-royal-amethyst" />
              ) : (
                <LogOut className="w-5 h-5 text-royal-amethyst" />
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <h2
                id="simple-logout-title"
                className="text-xl font-bold text-charcoal-purple tracking-tight"
              >
                {isSupervisor ? 'Keluar dari Mode Supervisor?' : 'Keluar dari Sesi Kasir?'}
              </h2>
              <p className="text-[13px] text-slate-purple leading-relaxed">
                {descriptionText}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-crisp-white hover:bg-lavender-mist border border-subtle-divider text-charcoal-purple text-sm font-semibold transition-colors duration-100"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSimpleLogout}
              className="py-2.5 px-4 rounded-xl bg-royal-amethyst hover:bg-royal-amethyst-hover active:scale-[0.99] text-white text-sm font-semibold transition-all duration-100"
            >
              Keluar
            </button>
          </div>

          {canQuitDesktopApp && (
            <div className="pt-3 border-t border-subtle-divider">
              <button
                type="button"
                onClick={handleLogoutAndQuit}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-100"
              >
                <Power className="w-4 h-4 shrink-0" />
                <span>Tutup Aplikasi POS</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Cabang A: Modal Tutup Shift / Ganti Kasir ketika ada shift aktif
  const expectedCash = activeShift.openingCash + effectiveCashSales;
  const cashDifference = actualCash !== null ? actualCash - expectedCash : null;
  const openedTime = formatTimeHm(activeShift.openedAt);
  const currentTime = formatTimeHm(new Date());

  const handleConfirm = () => {
    if (mode === 'lock') {
      const shiftLabel = activeShift.shiftName;
      logout();
      onClose();
      showToast(`Layar dikunci. ${shiftLabel} tetap berjalan.`, 'info', 3500);
      navigate('/login', { replace: true });
      return;
    }

    if (actualCash === null) return;
    closeShift(actualCash, summary);
    logout();
    onClose();

    showToast(
      'Shift ditutup. Laporan otomatis masuk ke Portal Supervisor.',
      'success',
      4500,
    );

    navigate('/login', { replace: true });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-shift-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#1F1633]/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[460px] max-h-[90vh] overflow-y-auto bg-crisp-white rounded-[20px] p-5 sm:p-6 tall:p-7 border border-subtle-divider shadow-[0_24px_60px_-15px_rgba(31,22,51,0.22)] flex flex-col gap-3.5 tall:gap-4 my-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-purple hover:text-charcoal-purple hover:bg-lavender-mist transition-colors duration-100"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2 pt-0.5">
          <div className="w-12 h-12 tall:w-14 tall:h-14 rounded-full bg-primary-soft border border-champagne-gold flex items-center justify-center">
            <LogOut className="w-5 h-5 text-royal-amethyst" />
          </div>

          <div className="flex flex-col gap-0.5">
            <h2
              id="end-shift-title"
              className="text-[21px] tall:text-2xl font-bold text-charcoal-purple tracking-tight"
            >
              Akhiri Sesi Kasir?
            </h2>
            <p className="text-[13px] text-slate-purple tabular-nums">
              {activeShift.cashierName} • {activeShift.shiftName} ({openedTime} – {currentTime})
            </p>
          </div>
        </div>

        {/* 2 Pilihan Mode */}
        <div role="radiogroup" aria-label="Pilih tindakan keluar" className="flex flex-col gap-2.5">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'lock'}
            onClick={() => setMode('lock')}
            className={`w-full text-left flex items-start gap-3 px-3.5 py-3 rounded-xl transition-all duration-100 ${
              mode === 'lock'
                ? 'bg-primary-soft/75 border-[1.5px] border-royal-amethyst'
                : 'bg-crisp-white border border-subtle-divider hover:border-primary-tonal-border'
            }`}
          >
            <span
              className={`mt-0.5 w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 ${
                mode === 'lock' ? 'border-royal-amethyst' : 'border-primary-tonal-border'
              }`}
            >
              {mode === 'lock' && <span className="w-2.5 h-2.5 rounded-full bg-royal-amethyst" />}
            </span>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-sm font-bold text-charcoal-purple">
                Ganti Kasir / Kunci Layar
              </span>
              <span className="text-xs text-slate-purple leading-snug">
                Shift tetap berjalan, hanya kembali ke layar PIN.
              </span>
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={mode === 'close'}
            onClick={() => setMode('close')}
            className={`w-full text-left flex items-start gap-3 px-3.5 py-3 rounded-xl transition-all duration-100 ${
              mode === 'close'
                ? 'bg-primary-soft/75 border-[1.5px] border-royal-amethyst'
                : 'bg-crisp-white border border-subtle-divider hover:border-primary-tonal-border'
            }`}
          >
            <span
              className={`mt-0.5 w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 ${
                mode === 'close' ? 'border-royal-amethyst' : 'border-primary-tonal-border'
              }`}
            >
              {mode === 'close' && <span className="w-2.5 h-2.5 rounded-full bg-royal-amethyst" />}
            </span>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-sm font-bold text-charcoal-purple">
                Tutup Shift &amp; Keluar
              </span>
              <span className="text-xs text-slate-purple leading-snug">
                Hitung kas laci dan simpan rekap shift ini.
              </span>
            </span>
          </button>
        </div>

        {/* Ringkasan & Input Kas Fisik saat Mode Tutup Shift */}
        {mode === 'close' && (
          <div className="flex flex-col gap-3">
            {/* Ringkasan Transaksi */}
            <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-3.5 flex flex-col gap-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-purple">
                Ringkasan Transaksi
              </p>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Total Pesanan</span>
                <span className="font-semibold text-charcoal-purple tabular-nums">
                  {summary.paidOrdersCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Total Barang Terjual</span>
                <span className="font-semibold text-charcoal-purple tabular-nums">
                  {summary.itemsSoldCount}
                </span>
              </div>
              {summary.heldOrdersCount > 0 && (
                <div className="flex items-center justify-between text-[13px] gap-2">
                  <span className="text-badge-amber-ink">Pesanan Masih Ditahan</span>
                  <span className="font-semibold text-badge-amber-ink tabular-nums">
                    {summary.heldOrdersCount}
                  </span>
                </div>
              )}
            </div>

            {/* Rincian Uang Masuk */}
            <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-3.5 flex flex-col gap-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-purple">
                Rincian Uang Masuk
              </p>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Tunai</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(summary.cashTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">QRIS</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(summary.qrisTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Kartu/EDC</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(summary.edcTotal)}
                </span>
              </div>
              <div className="h-px bg-subtle-divider my-0.5" />
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Subtotal / Omzet</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(summary.grossSales)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Diskon</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {summary.totalDiscount > 0
                    ? `-${formatRupiah(summary.totalDiscount)}`
                    : formatRupiah(0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">PPN</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(summary.totalTax)}
                </span>
              </div>
              <div className="h-px bg-subtle-divider my-0.5" />
              <div className="flex items-center justify-between text-sm gap-2">
                <span className="font-bold text-deep-velvet-purple">Total Penjualan Bersih</span>
                <span className="font-bold text-deep-velvet-purple tabular-nums">
                  {formatRupiah(summary.netSales)}
                </span>
              </div>
              {SHOW_PROFIT_IN_SHIFT_REPORT && (
                <div className="flex items-center justify-between text-[13px] gap-2 pt-0.5">
                  <span className="text-slate-purple">Estimasi Laba Kotor</span>
                  <span className="font-semibold text-badge-emerald-ink tabular-nums">
                    {summary.hasAllCostPrices && summary.grossProfit !== undefined
                      ? formatRupiah(summary.grossProfit)
                      : 'Menunggu data harga modal'}
                  </span>
                </div>
              )}
            </div>

            {/* Rekonsiliasi Kas Laci */}
            <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-3.5 flex flex-col gap-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-purple">
                Rekonsiliasi Kas Laci
              </p>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Modal Awal Kas</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(activeShift.openingCash)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px] gap-2">
                <span className="text-slate-purple">Penjualan Tunai</span>
                <span className="font-medium text-charcoal-purple tabular-nums">
                  {formatRupiah(effectiveCashSales)}
                </span>
              </div>
              <div className="h-px bg-subtle-divider my-0.5" />
              <div className="flex items-center justify-between text-sm gap-2">
                <span className="font-bold text-deep-velvet-purple">Total Kas Seharusnya</span>
                <span className="font-bold text-deep-velvet-purple tabular-nums">
                  {formatRupiah(expectedCash)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="actual-cash-input"
                className="text-xs font-semibold text-charcoal-purple"
              >
                Masukkan Jumlah Uang Tunai di Laci
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3.5 text-sm font-medium text-slate-purple">
                  Rp
                </span>
                <input
                  id="actual-cash-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={actualCash !== null ? formatRupiahNumber(actualCash) : ''}
                  onChange={(e) => setActualCash(parseDigitsToNumber(e.target.value))}
                  placeholder="0"
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl bg-crisp-white border border-subtle-divider text-base font-bold text-charcoal-purple tabular-nums focus:border-royal-amethyst focus:ring-2 focus:ring-royal-amethyst/15 focus:outline-none transition-colors duration-100"
                />
              </div>

              {/* Indikator Selisih Real-time */}
              {cashDifference === null ? (
                <p className="text-xs text-slate-purple">
                  Masukkan nominal uang tunai fisik di laci.
                </p>
              ) : cashDifference === 0 ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-badge-emerald-ink tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Sesuai (Selisih Rp 0)</span>
                </p>
              ) : cashDifference < 0 ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE123C] tabular-nums">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Kurang Rp {formatRupiahNumber(Math.abs(cashDifference))} dari kas seharusnya</span>
                </p>
              ) : (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-badge-amber-ink tabular-nums">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Lebih Rp {formatRupiahNumber(cashDifference)} dari kas seharusnya</span>
                </p>
              )}
            </div>

            <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl px-3 py-2 text-xs text-[#6B6080]">
              Seluruh laporan shift ini akan otomatis tersimpan dan masuk ke Portal Supervisor saat shift ditutup.
            </div>
          </div>
        )}

        {/* Tombol Aksi */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl bg-crisp-white hover:bg-lavender-mist border border-subtle-divider text-charcoal-purple text-sm font-semibold transition-colors duration-100"
          >
            Batal
          </button>

          {mode === 'lock' ? (
            <button
              type="button"
              onClick={handleConfirm}
              className="py-2.5 px-4 rounded-xl bg-royal-amethyst hover:bg-royal-amethyst-hover active:scale-[0.99] text-white text-sm font-semibold transition-all duration-100"
            >
              Kunci Layar
            </button>
          ) : (
            <button
              type="button"
              disabled={actualCash === null}
              onClick={handleConfirm}
              className="py-2.5 px-4 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] active:scale-[0.99] text-white text-sm font-semibold transition-all duration-100 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#BE123C]"
            >
              Tutup Shift &amp; Keluar
            </button>
          )}
        </div>

        {canQuitDesktopApp && (
          <div className="pt-2.5 border-t border-subtle-divider">
            <button
              type="button"
              onClick={() => {
                onClose();
                quitApp();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-100"
            >
              <Power className="w-4 h-4 shrink-0" />
              <span>Tutup Aplikasi ke Desktop (Shift Tetap Tersimpan)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
