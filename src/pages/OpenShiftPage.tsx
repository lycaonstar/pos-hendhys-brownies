import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Minus, Plus, RotateCcw, Store } from 'lucide-react';
import { PosBackdropSkeleton } from '../components/shift/PosBackdropSkeleton';
import { useAuth } from '../context/AuthContext';
import { MIN_OPENING_CASH, useShift } from '../context/ShiftContext';
import { useToast } from '../context/ToastContext';
import type { ShiftName } from '../types/shift';
import {
  formatRupiah,
  formatRupiahNumber,
  parseDigitsToNumber,
} from '../utils/currencyUtils';
import { formatIndonesianShortDate, getActiveShiftLabel } from '../utils/shiftUtils';
import { handleTitleCaseChange, toTitleCase } from '../utils/textFormat';

const SHIFT_OPTIONS: readonly ShiftName[] = ['Shift Pagi', 'Shift Sore', 'Shift Malam'];

interface CashDenomination {
  value: number;
  label: string;
  tag?: string;
}

const CASH_DENOMINATIONS: readonly CashDenomination[] = [
  { value: 1_000, label: 'Rp 1.000', tag: 'Koin' },
  { value: 2_000, label: 'Rp 2.000' },
  { value: 5_000, label: 'Rp 5.000' },
  { value: 10_000, label: 'Rp 10.000' },
  { value: 20_000, label: 'Rp 20.000' },
  { value: 50_000, label: 'Rp 50.000' },
  { value: 100_000, label: 'Rp 100.000' },
];

type DenominationCounts = Record<number, number>;

const INITIAL_COUNTS: DenominationCounts = Object.fromEntries(
  CASH_DENOMINATIONS.map((item) => [item.value, 0]),
);

export default function OpenShiftPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { hasOpenShift, openShift } = useShift();
  const { showToast } = useToast();

  const [shiftName, setShiftName] = useState<ShiftName>(() => getActiveShiftLabel(new Date()));
  const [openingCash, setOpeningCash] = useState<number | null>(0);
  const [counts, setCounts] = useState<DenominationCounts>(INITIAL_COUNTS);
  const [note, setNote] = useState<string>('');

  const totalPieces = useMemo(
    () => Object.values(counts).reduce((sum, qty) => sum + qty, 0),
    [counts],
  );

  if (!user) return null;
  if (hasOpenShift) {
    return <Navigate to="/kasir" replace />;
  }

  const todayFormatted = formatIndonesianShortDate(new Date());

  const updateDenominationCount = (value: number, nextQty: number) => {
    const safeQty = Math.max(0, Math.min(999, Math.floor(nextQty)));
    setCounts((prev) => {
      const updated = { ...prev, [value]: safeQty };
      const sum = CASH_DENOMINATIONS.reduce(
        (acc, item) => acc + item.value * (updated[item.value] ?? 0),
        0,
      );
      setOpeningCash(sum);
      return updated;
    });
  };

  const handleManualCashChange = (raw: string) => {
    const parsed = parseDigitsToNumber(raw);
    setOpeningCash(parsed);
    if (totalPieces > 0) {
      setCounts(INITIAL_COUNTS);
    }
  };

  const handleResetCash = () => {
    setCounts(INITIAL_COUNTS);
    setOpeningCash(0);
  };

  const isOpeningCashValid = openingCash !== null && openingCash >= MIN_OPENING_CASH;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isOpeningCashValid || openingCash === null) {
      showToast(
        `Modal awal kas minimal ${formatRupiah(MIN_OPENING_CASH)} untuk membuka shift.`,
        'error',
        3500,
      );
      return;
    }

    openShift({
      cashierId: user.id,
      cashierName: user.displayLabel,
      shiftName,
      openingCash,
      note: toTitleCase(note.trim()),
    });

    showToast(
      `${shiftName} dibuka dengan modal awal ${formatRupiah(openingCash)}.`,
      'success',
      3500,
    );
    navigate('/kasir', { replace: true });
  };

  const handleBackToLogin = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      <PosBackdropSkeleton />

      {/* Overlay Modal Buka Shift */}
      <div className="fixed inset-0 z-40 bg-[#1F1633]/35 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
        <form
          onSubmit={handleSubmit}
          aria-labelledby="open-shift-title"
          className="w-full max-w-[460px] max-h-[94vh] overflow-y-auto bg-crisp-white rounded-[20px] p-5 sm:p-6 border border-subtle-divider shadow-[0_24px_60px_-15px_rgba(31,22,51,0.22)] flex flex-col gap-4 my-auto"
        >
          {/* Header Modal */}
          <header className="flex flex-col items-center text-center gap-2">
            <div className="w-12 h-12 rounded-full bg-primary-soft border border-champagne-gold flex items-center justify-center">
              <Store className="w-5 h-5 text-royal-amethyst" />
            </div>

            <div className="flex flex-col gap-0.5">
              <h1
                id="open-shift-title"
                className="text-[21px] sm:text-2xl font-bold text-charcoal-purple tracking-tight"
              >
                Buka Shift Baru
              </h1>
              <p className="text-[13px] text-slate-purple tabular-nums">
                {user.displayLabel} • {todayFormatted}
              </p>
            </div>
          </header>

          {/* Segmented Shift Selector */}
          <div
            role="radiogroup"
            aria-label="Pilih shift aktif"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-lavender-mist border border-subtle-divider"
          >
            {SHIFT_OPTIONS.map((option) => {
              const selected = shiftName === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setShiftName(option)}
                  className={`py-2 px-1.5 rounded-lg text-xs sm:text-[13px] transition-all duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst ${
                    selected
                      ? 'bg-royal-amethyst text-white font-semibold shadow-sm'
                      : 'text-slate-purple hover:text-charcoal-purple font-medium'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>

          {/* Input Modal Awal Kas */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="opening-cash-input"
                className="text-xs font-semibold text-charcoal-purple"
              >
                Modal Awal Kas di Laci
              </label>
              {(openingCash ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={handleResetCash}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-purple hover:text-royal-amethyst transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3.5 text-sm font-medium text-slate-purple">
                Rp
              </span>
              <input
                id="opening-cash-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={openingCash !== null ? formatRupiahNumber(openingCash) : ''}
                onChange={(e) => handleManualCashChange(e.target.value)}
                placeholder="500.000"
                className={`w-full pl-11 pr-4 py-2.5 rounded-xl bg-crisp-white border text-base font-bold text-charcoal-purple tabular-nums focus:ring-2 focus:outline-none transition-colors duration-100 ${
                  isOpeningCashValid
                    ? 'border-subtle-divider focus:border-royal-amethyst focus:ring-royal-amethyst/15'
                    : 'border-amber-400/80 focus:border-amber-500 focus:ring-amber-500/15'
                }`}
              />
            </div>

            {isOpeningCashValid ? (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                <span>Modal awal memenuhi batas minimal {formatRupiah(MIN_OPENING_CASH)}.</span>
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 tabular-nums">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span>
                  Modal awal kas minimal {formatRupiah(MIN_OPENING_CASH)} (kurang{' '}
                  {formatRupiah(MIN_OPENING_CASH - (openingCash ?? 0))}).
                </span>
              </p>
            )}

            {/* Rincian Pecahan Uang Indonesia (Rp 1.000 Koin – Rp 100.000) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-purple">
                <span className="font-medium">Pilih pecahan uang di laci</span>
                {totalPieces > 0 && (
                  <span className="font-semibold text-royal-amethyst tabular-nums">
                    {totalPieces} keping/lembar
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {CASH_DENOMINATIONS.map((denom, index) => {
                  const qty = counts[denom.value] ?? 0;
                  const isLastOdd =
                    CASH_DENOMINATIONS.length % 2 === 1 &&
                    index === CASH_DENOMINATIONS.length - 1;

                  return (
                    <div
                      key={denom.value}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                        isLastOdd ? 'sm:col-span-2' : ''
                      } ${
                        qty > 0
                          ? 'bg-primary-soft/60 border-royal-amethyst/40'
                          : 'bg-lavender-mist/60 border-subtle-divider'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-bold text-charcoal-purple tabular-nums whitespace-nowrap">
                          {denom.label}
                        </span>
                        {denom.tag && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-crisp-white border border-subtle-divider text-slate-purple">
                            {denom.tag}
                          </span>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        {qty > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateDenominationCount(denom.value, qty - 1)}
                              aria-label={`Kurangi ${denom.label}`}
                              className="w-7 h-7 rounded-lg border border-subtle-divider bg-crisp-white flex items-center justify-center text-charcoal-purple hover:border-royal-amethyst hover:text-royal-amethyst active:scale-95 transition-all"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="min-w-[22px] text-center text-xs font-bold text-royal-amethyst tabular-nums">
                              {qty}
                            </span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => updateDenominationCount(denom.value, qty + 1)}
                          aria-label={`Tambah ${denom.label}`}
                          className="w-7 h-7 rounded-lg bg-royal-amethyst hover:bg-royal-amethyst-hover text-white flex items-center justify-center shadow-sm active:scale-95 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Catatan Opsional */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="shift-note-input"
              className="text-xs font-semibold text-charcoal-purple"
            >
              Catatan (opsional)
            </label>
            <input
              id="shift-note-input"
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => handleTitleCaseChange(e, setNote)}
              placeholder="Contoh: Uang pecah lengkap"
              className="w-full px-3.5 py-2.5 rounded-xl bg-crisp-white border border-subtle-divider text-sm text-charcoal-purple placeholder:text-slate-purple/75 focus:border-royal-amethyst focus:ring-2 focus:ring-royal-amethyst/15 focus:outline-none transition-colors duration-100"
            />
          </div>

          {/* Tombol Utama & Kembali */}
          <div className="flex flex-col gap-2.5 pt-0.5">
            <button
              type="submit"
              disabled={!isOpeningCashValid}
              className="w-full py-3 px-5 rounded-xl bg-royal-amethyst hover:bg-royal-amethyst-hover active:scale-[0.99] text-white text-[15px] font-semibold transition-all duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-royal-amethyst"
            >
              Mulai Shift &amp; Buka Kasir
            </button>

            <button
              type="button"
              onClick={handleBackToLogin}
              className="self-center text-[13px] font-medium text-slate-purple hover:text-royal-amethyst transition-colors duration-100 focus-visible:outline-none focus-visible:underline"
            >
              Kembali ke Login
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
