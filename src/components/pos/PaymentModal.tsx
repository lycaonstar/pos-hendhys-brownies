import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Delete,
  Info,
  QrCode,
  X,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import {
  type OrderType,
  type PaymentMethod,
} from '../../types/pos';
import { formatRupiah, formatRupiahNumber } from '../../utils/currencyUtils';

export interface PaymentCompletionPayload {
  paymentMethod: PaymentMethod;
  paidAmount: number;
  changeAmount: number;
  referenceNo?: string;
}

interface PaymentModalProps {
  isOpen: boolean;
  orderLabel: string;
  orderType: OrderType;
  totalQty: number;
  subtotal: number;
  discount: number;
  serviceCharge?: number;
  tax: number;
  totalAmount: number;
  onClose: () => void;
  onCompletePayment: (payload: PaymentCompletionPayload) => void;
}

const MAX_CASH_INPUT = 999_999_999;

const PAYMENT_OPTIONS: ReadonlyArray<{
  value: PaymentMethod;
  label: string;
  title: string;
  icon: typeof Banknote;
}> = [
  {
    value: 'Tunai',
    label: 'Tunai',
    title: 'Pembayaran Tunai',
    icon: Banknote,
  },
  {
    value: 'QRIS',
    label: 'QRIS',
    title: 'Pembayaran QRIS',
    icon: QrCode,
  },
  {
    value: 'Kartu/EDC',
    label: 'Kartu / EDC',
    title: 'Pembayaran Kartu / EDC',
    icon: CreditCard,
  },
];

function getNextMultiple(amount: number, step: number): number {
  if (amount <= 0) return step;
  const remainder = amount % step;
  return remainder === 0 ? amount + step : Math.ceil(amount / step) * step;
}

function getQuickCashSuggestions(total: number): number[] {
  const candidates = new Set<number>();

  const next10k = getNextMultiple(total, 10_000);
  const next50k = getNextMultiple(total, 50_000);
  const next100k = getNextMultiple(total, 100_000);

  candidates.add(next10k);
  candidates.add(next50k);
  candidates.add(next100k);

  const standardBills = [20_000, 50_000, 100_000, 150_000, 200_000, 300_000, 500_000, 1_000_000];
  for (const bill of standardBills) {
    if (bill > total) candidates.add(bill);
  }

  const sorted = Array.from(candidates)
    .filter((value) => value > total)
    .sort((a, b) => a - b);

  while (sorted.length < 3) {
    const last = sorted[sorted.length - 1] ?? total;
    sorted.push(getNextMultiple(last, 50_000));
  }

  return sorted.slice(0, 3);
}

export function PaymentModal({
  isOpen,
  orderLabel,
  orderType,
  totalQty,
  subtotal,
  discount,
  serviceCharge = 0,
  tax,
  totalAmount,
  onClose,
  onCompletePayment,
}: PaymentModalProps) {
  const { settings } = useSettings();

  const availableOptions = useMemo(() => {
    const pm = settings.paymentMethods;
    const filtered = PAYMENT_OPTIONS.filter((opt) => {
      if (opt.value === 'Tunai') return pm.cash.enabled;
      if (opt.value === 'QRIS') return pm.qris.enabled;
      return pm.card.enabled;
    });
    return filtered.length > 0 ? filtered : [PAYMENT_OPTIONS[0]];
  }, [settings.paymentMethods]);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(
    () => availableOptions[0]?.value ?? 'Tunai',
  );
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [referenceNo, setReferenceNo] = useState<string>('');

  const taxPercentLabel = settings.taxRate;
  const quickAmounts = useMemo(() => getQuickCashSuggestions(totalAmount), [totalAmount]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedMethod(availableOptions[0]?.value ?? 'Tunai');
    setPaidAmount(0);
    setReferenceNo('');
  }, [isOpen, availableOptions]);

  const appendDigits = useCallback((digits: string) => {
    setPaidAmount((prev) => {
      const nextStr = prev === 0 ? digits : `${prev}${digits}`;
      const nextNum = Number(nextStr.replace(/\D/g, ''));
      if (!Number.isFinite(nextNum)) return prev;
      return Math.min(nextNum, MAX_CASH_INPUT);
    });
  }, []);

  const handleBackspace = useCallback(() => {
    setPaidAmount((prev) => (prev <= 9 ? 0 : Math.floor(prev / 10)));
  }, []);

  const canSubmitCash = paidAmount >= totalAmount;

  const handleSubmit = useCallback(() => {
    if (selectedMethod === 'Tunai') {
      if (paidAmount < totalAmount) return;
      onCompletePayment({
        paymentMethod: 'Tunai',
        paidAmount,
        changeAmount: paidAmount - totalAmount,
      });
      return;
    }

    if (selectedMethod === 'QRIS') {
      onCompletePayment({
        paymentMethod: 'QRIS',
        paidAmount: totalAmount,
        changeAmount: 0,
      });
      return;
    }

    const trimmedRef = referenceNo.trim();
    onCompletePayment({
      paymentMethod: 'Kartu/EDC',
      paidAmount: totalAmount,
      changeAmount: 0,
      ...(trimmedRef ? { referenceNo: trimmedRef } : {}),
    });
  }, [selectedMethod, paidAmount, totalAmount, referenceNo, onCompletePayment]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (selectedMethod !== 'Tunai') return;

      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isEditable) return;

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        appendDigits(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === 'Enter' && paidAmount >= totalAmount) {
        event.preventDefault();
        handleSubmit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    selectedMethod,
    paidAmount,
    totalAmount,
    onClose,
    appendDigits,
    handleBackspace,
    handleSubmit,
  ]);

  if (!isOpen) return null;

  const activeOption =
    availableOptions.find((opt) => opt.value === selectedMethod) ?? availableOptions[0];
  const changeAmount = paidAmount - totalAmount;
  const shortageAmount = totalAmount - paidAmount;
  const hasQrisImage = settings.qrisImageUrl.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-[#1F1633]/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto font-sans"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[760px] rounded-[20px] overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-12 bg-white my-auto"
      >
        {/* Kolom Kiri: Ringkasan Tagihan & Metode Pembayaran */}
        <div className="md:col-span-5 bg-[#F8F7FC] p-6 flex flex-col justify-between gap-6 border-b md:border-b-0 md:border-r border-[#E9E4F5]">
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B6080]">
                Total Tagihan
              </p>
              <p className="mt-1 text-[32px] leading-tight font-extrabold text-[#2E1065] tabular-nums tracking-tight">
                {formatRupiah(totalAmount)}
              </p>
            </div>

            <div className="inline-flex items-center flex-wrap gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E9E4F5] text-[12px] font-semibold text-[#5B21B6] tabular-nums shadow-sm">
              <span>{orderLabel}</span>
              <span className="text-[#6B6080]">•</span>
              <span>{orderType}</span>
              <span className="text-[#6B6080]">•</span>
              <span>{totalQty} Item</span>
            </div>

            <div className="pt-3 border-t border-[#E9E4F5] space-y-2 text-[13px]">
              <div className="flex items-center justify-between text-[#6B6080]">
                <span>Subtotal</span>
                <span className="font-semibold text-[#1F1633] tabular-nums">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#6B6080]">
                <span>Diskon</span>
                <span className="font-semibold text-[#1F1633] tabular-nums">
                  {discount > 0 ? `-${formatRupiah(discount)}` : formatRupiah(0)}
                </span>
              </div>
              {settings.serviceChargeEnabled && serviceCharge > 0 && (
                <div className="flex items-center justify-between text-[#6B6080]">
                  <span>Biaya Layanan ({settings.serviceChargeRate}%)</span>
                  <span className="font-semibold text-[#1F1633] tabular-nums">
                    {formatRupiah(serviceCharge)}
                  </span>
                </div>
              )}
              {settings.taxEnabled && (
                <div className="flex items-center justify-between text-[#6B6080]">
                  <span>PPN ({taxPercentLabel}%)</span>
                  <span className="font-semibold text-[#1F1633] tabular-nums">
                    {formatRupiah(tax)}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6B6080]">
              Metode Pembayaran
            </p>
            <div role="radiogroup" aria-label="Pilih metode pembayaran" className="space-y-2">
              {availableOptions.map((option) => {
                const Icon = option.icon;
                const active = selectedMethod === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedMethod(option.value)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all duration-150 ${
                      active
                        ? 'border-2 border-[#6D28D9] bg-white shadow-sm'
                        : 'border border-[#E9E4F5] bg-white/60 hover:bg-white hover:border-[#6D28D9]/40'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[#F3E8FF] text-[#6D28D9]'
                          : 'bg-[#F8F7FC] text-[#6B6080]'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px]" strokeWidth={2} />
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        active ? 'text-[#2E1065]' : 'text-[#1F1633]'
                      }`}
                    >
                      {option.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Area Input Pembayaran Dinamis */}
        <div className="md:col-span-7 bg-white p-6 flex flex-col justify-between gap-5">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <h2
              id="payment-modal-title"
              className="text-lg font-bold text-[#1F1633] tracking-tight"
            >
              {activeOption.title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal pembayaran"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mode Tunai */}
          {selectedMethod === 'Tunai' && (
            <div className="flex-1 flex flex-col gap-3.5">
              {/* Uang Diterima */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#6B6080]">Uang Diterima</p>
                <div className="flex items-center justify-between gap-3 bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl px-4 py-3">
                  <span className="text-base font-bold text-[#6B6080]">Rp</span>
                  <span className="text-[28px] leading-none font-extrabold text-[#1F1633] tabular-nums">
                    {formatRupiahNumber(paidAmount)}
                  </span>
                </div>
              </div>

              {/* 4 Chip Nominal Cepat */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setPaidAmount(totalAmount)}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all duration-150 select-none active:scale-95 whitespace-nowrap ${
                    paidAmount === totalAmount && totalAmount > 0
                      ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                      : 'border-[#E9E4F5] bg-white text-[#1F1633] hover:border-[#6D28D9]/50'
                  }`}
                >
                  Uang Pas
                </button>
                {quickAmounts.map((amount) => {
                  const active = paidAmount === amount;
                  return (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setPaidAmount(amount)}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold tabular-nums transition-all duration-150 select-none active:scale-95 whitespace-nowrap ${
                        active
                          ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9]'
                          : 'border-[#E9E4F5] bg-white text-[#1F1633] hover:border-[#6D28D9]/50'
                      }`}
                    >
                      {formatRupiahNumber(amount)}
                    </button>
                  );
                })}
              </div>

              {/* Keypad Numerik 3x4 */}
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => appendDigits(key)}
                    className="h-12 rounded-xl bg-[#F8F7FC] hover:bg-[#F3E8FF] border border-[#E9E4F5] text-lg font-bold text-[#1F1633] tabular-nums select-none active:scale-95 transition-all duration-100"
                  >
                    {key}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleBackspace}
                  aria-label="Hapus 1 digit"
                  className="h-12 rounded-xl bg-[#F8F7FC] hover:bg-[#FEE2E2]/70 border border-[#E9E4F5] text-sm font-bold text-[#6B6080] hover:text-[#991B1B] inline-flex items-center justify-center gap-1.5 select-none active:scale-95 transition-all duration-100"
                >
                  <Delete className="w-4 h-4" />
                  <span>Hapus</span>
                </button>
              </div>

              {/* Kotak Status Kembalian / Kurang Bayar */}
              {paidAmount === 0 ? (
                <div className="rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] px-4 py-3 text-center text-xs font-semibold text-[#6B6080]">
                  Masukkan nominal uang diterima
                </div>
              ) : paidAmount >= totalAmount ? (
                <div className="rounded-xl bg-[#D1FAE5]/70 px-4 py-3 flex items-center justify-between gap-2 text-[#065F46]">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Kembalian</span>
                  </span>
                  <span className="text-lg font-extrabold tabular-nums">
                    {formatRupiah(changeAmount)}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[#FEE2E2]/70 px-4 py-3 flex items-center justify-between gap-2 text-[#991B1B]">
                  <span className="text-sm font-semibold">Kurang Bayar</span>
                  <span className="text-lg font-extrabold tabular-nums">
                    {formatRupiah(shortageAmount)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmitCash}
                className="w-full py-3.5 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] disabled:opacity-45 disabled:pointer-events-none active:scale-[0.99] transition-all duration-150"
              >
                Selesaikan Pembayaran
              </button>
            </div>
          )}

          {/* Mode QRIS */}
          {selectedMethod === 'QRIS' && (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#6B6080]">
                    Nominal Pembayaran
                  </span>
                  <span className="text-xl font-extrabold text-[#2E1065] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>

                <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E9E4F5] bg-[#F8F7FC]/60 p-6 min-h-[240px] text-center">
                  {hasQrisImage ? (
                    <div className="flex flex-col items-center gap-2">
                      <img
                        src={settings.qrisImageUrl}
                        alt="QRIS Statis Toko"
                        className="max-w-[220px] max-h-[220px] w-full h-auto object-contain rounded-xl bg-white p-2 border border-[#E9E4F5] shadow-sm"
                      />
                      {settings.paymentMethods.qris.merchantName.trim() && (
                        <p className="text-xs font-bold text-[#1F1633]">
                          {settings.paymentMethods.qris.merchantName.trim()}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3 max-w-[240px]">
                      <div className="w-16 h-16 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center">
                        <QrCode className="w-9 h-9" strokeWidth={1.75} />
                      </div>
                      <p className="text-xs font-semibold text-[#6B6080] leading-relaxed">
                        {settings.paymentMethods.qris.merchantName.trim() ||
                          'QRIS Statis Toko'}{' '}
                        — atur gambar di Pengaturan
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2 rounded-xl bg-[#F3E8FF]/60 border border-[#E9E4F5] px-3.5 py-2.5 text-xs text-[#5B21B6]">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed font-medium">
                    {settings.paymentMethods.qris.note.trim() ||
                      'Pastikan pembayaran dari pelanggan sudah masuk sebelum menyelesaikan transaksi.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                className="w-full py-3.5 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
              >
                Selesaikan Pembayaran
              </button>
            </div>
          )}

          {/* Mode Kartu / EDC */}
          {selectedMethod === 'Kartu/EDC' && (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#F8F7FC] border border-[#E9E4F5] p-5 text-center space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center">
                    <CreditCard className="w-6 h-6" strokeWidth={1.75} />
                  </div>
                  <p className="text-xs font-semibold text-[#6B6080]">
                    Nominal untuk digesek / tap pada mesin EDC
                    {settings.paymentMethods.card.bankInfo.trim()
                      ? ` (${settings.paymentMethods.card.bankInfo.trim()})`
                      : ''}
                  </p>
                  <p className="text-[28px] leading-tight font-extrabold text-[#2E1065] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </p>
                  {settings.paymentMethods.card.note.trim() && (
                    <p className="text-[11px] text-[#6B6080]">
                      {settings.paymentMethods.card.note.trim()}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edc-reference-input"
                    className="block text-xs font-semibold text-[#1F1633]"
                  >
                    No. Referensi / 4 Digit Terakhir Kartu (opsional)
                  </label>
                  <input
                    id="edc-reference-input"
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="Contoh: 4821 atau REF-123456"
                    className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-4 py-3 text-sm font-medium text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                className="w-full py-3.5 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] active:scale-[0.99] transition-all duration-150"
              >
                Selesaikan Pembayaran
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
