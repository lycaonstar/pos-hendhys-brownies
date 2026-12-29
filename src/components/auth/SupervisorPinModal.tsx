import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Clock, Loader2, ShieldCheck, X, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  APPROVAL_STORAGE_KEY,
  cancelApprovalRequest,
  createApprovalRequest,
  getApprovalRequestById,
  type ApprovalRequest,
  type ApprovalType,
} from '../../utils/approvalService';
import { formatRupiah, formatRupiahNumber, parseDigitsToNumber } from '../../utils/currencyUtils';
import { handleTitleCaseChange, toTitleCase } from '../../utils/textFormat';

export interface SupervisorPinConfirmPayload {
  supervisorName: string;
  reason: string;
  approvedAmount?: number;
}

interface SupervisorPinModalProps {
  open: boolean;
  requestType: ApprovalType;
  orderId?: string;
  orderLabel: string;
  orderTotal: number;
  existingRequestId?: string | null;
  title?: string;
  subtitle: string;
  helperPill?: string;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonOptions?: string[];
  requireAmount?: boolean;
  maxAmount?: number;
  confirmLabel?: string;
  skipPin?: boolean;
  onConfirm: (payload: SupervisorPinConfirmPayload) => void;
  onCancel: () => void;
  onRequestSubmitted?: () => void;
}

type ModalMode = 'form' | 'waiting' | 'rejected' | 'expired';

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const minutes = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const seconds = String(totalSec % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function SupervisorPinModal({
  open,
  requestType,
  orderId,
  orderLabel,
  orderTotal,
  existingRequestId = null,
  title = 'Persetujuan Supervisor',
  subtitle,
  helperPill,
  requireReason = false,
  reasonLabel = 'Alasan Void',
  reasonOptions,
  requireAmount = false,
  maxAmount,
  confirmLabel = 'Kirim Permintaan',
  skipPin = false,
  onConfirm,
  onCancel,
  onRequestSubmitted,
}: SupervisorPinModalProps) {
  const { user } = useAuth();

  const [mode, setMode] = useState<ModalMode>('form');
  const [selectedReason, setSelectedReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountNote, setDiscountNote] = useState('');
  const [activeRequest, setActiveRequest] = useState<ApprovalRequest | null>(null);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  const handledRequestIdRef = useRef<string | null>(null);
  const effectiveMaxAmount = typeof maxAmount === 'number' ? maxAmount : orderTotal;

  const hasReasonOptions = Boolean(reasonOptions && reasonOptions.length > 0);
  const lastReasonOption = hasReasonOptions ? reasonOptions![reasonOptions!.length - 1] : '';
  const isCustomReasonActive =
    requireReason &&
    (!hasReasonOptions || (selectedReason === lastReasonOption && lastReasonOption === 'Lainnya...'));

  const finalReason = useMemo(() => {
    if (requireAmount && !requireReason) {
      return toTitleCase(discountNote.trim());
    }
    if (!requireReason) return '';
    if (!hasReasonOptions) return toTitleCase(customReason.trim());
    if (selectedReason === 'Lainnya...') return toTitleCase(customReason.trim());
    return selectedReason.trim();
  }, [requireAmount, requireReason, discountNote, hasReasonOptions, selectedReason, customReason]);

  const isAmountValid = !requireAmount || (discountAmount > 0 && discountAmount <= effectiveMaxAmount);
  const isReasonValid = !requireReason || finalReason.length > 0;
  const canSubmit = isAmountValid && isReasonValid;

  const resetFormFields = useCallback(() => {
    setSelectedReason(reasonOptions && reasonOptions.length > 0 ? reasonOptions[0] : '');
    setCustomReason('');
    setDiscountAmount(0);
    setDiscountNote('');
  }, [reasonOptions]);

  useEffect(() => {
    if (!open) return;
    handledRequestIdRef.current = null;
    setNowTs(Date.now());
    resetFormFields();

    if (!skipPin && existingRequestId) {
      const existing = getApprovalRequestById(existingRequestId);
      if (existing && existing.status === 'pending') {
        setActiveRequest(existing);
        setMode('waiting');
        return;
      }
      if (existing && existing.status === 'rejected') {
        setActiveRequest(existing);
        setMode('rejected');
        return;
      }
      if (existing && existing.status === 'expired') {
        setActiveRequest(existing);
        setMode('expired');
        return;
      }
    }

    setActiveRequest(null);
    setMode('form');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, skipPin, existingRequestId]);

  const syncActiveRequestStatus = useCallback(() => {
    if (!activeRequest) return;
    const latest = getApprovalRequestById(activeRequest.id);
    setNowTs(Date.now());

    if (!latest) return;
    setActiveRequest(latest);

    if (latest.status === 'approved') {
      if (handledRequestIdRef.current === latest.id) return;
      handledRequestIdRef.current = latest.id;
      onConfirm({
        supervisorName: latest.resolvedBy || 'Supervisor',
        reason: latest.reason,
        approvedAmount: latest.requestedDiscount,
      });
      return;
    }

    if (latest.status === 'rejected') {
      setMode('rejected');
      return;
    }

    if (latest.status === 'expired') {
      setMode('expired');
    }
  }, [activeRequest, onConfirm]);

  useEffect(() => {
    if (!open || skipPin || mode !== 'waiting' || !activeRequest) return;

    syncActiveRequestStatus();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === APPROVAL_STORAGE_KEY || event.key === null) {
        syncActiveRequestStatus();
      }
    };

    window.addEventListener('storage', handleStorage);
    const pollId = window.setInterval(syncActiveRequestStatus, 1500);
    const tickId = window.setInterval(() => setNowTs(Date.now()), 1000);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.clearInterval(pollId);
      window.clearInterval(tickId);
    };
  }, [open, skipPin, mode, activeRequest, syncActiveRequestStatus]);

  const handleCloseAction = useCallback(() => {
    if (!skipPin && mode === 'waiting' && requestType === 'discount' && activeRequest) {
      cancelApprovalRequest(activeRequest.id);
      onRequestSubmitted?.();
    }
    onCancel();
  }, [skipPin, mode, requestType, activeRequest, onRequestSubmitted, onCancel]);

  const handleCancelRequest = useCallback(() => {
    if (activeRequest) {
      cancelApprovalRequest(activeRequest.id);
      onRequestSubmitted?.();
    }
    onCancel();
  }, [activeRequest, onRequestSubmitted, onCancel]);

  const handleResubmit = () => {
    setActiveRequest(null);
    handledRequestIdRef.current = null;
    resetFormFields();
    setMode('form');
  };

  const handleAmountChange = (raw: string) => {
    const parsed = parseDigitsToNumber(raw);
    if (parsed === null) {
      setDiscountAmount(0);
      return;
    }
    setDiscountAmount(parsed);
  };

  const handleSubmit = () => {
    if (!canSubmit) return;

    if (skipPin) {
      onConfirm({
        supervisorName: user?.name || 'Supervisor',
        reason: finalReason,
        ...(requireAmount ? { approvedAmount: discountAmount } : {}),
      });
      return;
    }

    const created = createApprovalRequest({
      type: requestType,
      orderId,
      orderLabel,
      orderTotal,
      ...(requireAmount ? { requestedDiscount: discountAmount } : {}),
      reason: finalReason,
      cashierName: user?.name || 'Kasir',
    });

    setActiveRequest(created);
    setNowTs(Date.now());
    setMode('waiting');
    onRequestSubmitted?.();
  };

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleCloseAction();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, handleCloseAction]);

  if (!open) return null;

  const remainingMs = activeRequest ? Math.max(0, activeRequest.expiresAt - nowTs) : 0;
  const actionLabel = requestType === 'void' ? 'Void Transaksi' : 'Diskon Manual';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="supervisor-approval-modal-title"
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-[#1F1633]/55 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseAction();
        }
      }}
    >
      <div className="relative w-full max-w-[420px] max-h-[92dvh] overflow-y-auto rounded-[20px] bg-white p-6 shadow-2xl border-t-4 border-t-[#E5C158] font-sans">
        <button
          type="button"
          onClick={handleCloseAction}
          aria-label="Tutup modal persetujuan"
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* MODE: FORM (atau Supervisor Skip) */}
        {(skipPin || mode === 'form') && (
          <>
            <div className="flex flex-col items-center text-center pt-1">
              <div className="w-12 h-12 rounded-full bg-[#FEF3C7] text-[#B45309] flex items-center justify-center mb-3">
                <ShieldCheck className="w-6 h-6" strokeWidth={2} />
              </div>
              <h2
                id="supervisor-approval-modal-title"
                className="text-lg font-bold text-[#1F1633] tracking-tight"
              >
                {title}
              </h2>
              <p className="mt-1.5 text-sm text-[#6B6080] leading-relaxed">
                {subtitle}
              </p>
              {helperPill && (
                <span className="mt-2.5 inline-flex items-center px-3 py-1 rounded-full bg-[#F8F7FC] border border-[#E9E4F5] text-xs font-medium text-[#6B6080]">
                  {helperPill}
                </span>
              )}
            </div>

            <div className="mt-5 space-y-4">
              {skipPin && (
                <div className="rounded-xl bg-[#FEF3C7]/70 border border-[#E5C158]/60 px-3.5 py-2.5 text-xs font-medium text-[#92400E] text-center leading-relaxed">
                  Anda masuk sebagai Supervisor. Perubahan dapat langsung dikonfirmasi tanpa antrean persetujuan.
                </div>
              )}

              {requireAmount && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="approval-discount-amount"
                      className="block text-xs font-bold text-[#1F1633]"
                    >
                      Nominal Diskon
                    </label>
                    <div
                      className={`flex items-center gap-2 rounded-xl border bg-[#F8F7FC] px-3.5 py-2.5 transition-colors ${
                        discountAmount > effectiveMaxAmount
                          ? 'border-[#BE123C]'
                          : 'border-[#E9E4F5] focus-within:border-[#6D28D9]'
                      }`}
                    >
                      <span className="text-sm font-bold text-[#6B6080]">Rp</span>
                      <input
                        id="approval-discount-amount"
                        type="text"
                        inputMode="numeric"
                        value={discountAmount > 0 ? formatRupiahNumber(discountAmount) : ''}
                        onChange={(e) => handleAmountChange(e.target.value)}
                        placeholder="0"
                        className="flex-1 bg-transparent text-sm font-bold text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none tabular-nums"
                      />
                    </div>
                    <p
                      className={`text-xs tabular-nums ${
                        discountAmount > effectiveMaxAmount
                          ? 'font-semibold text-[#BE123C]'
                          : 'text-[#6B6080]'
                      }`}
                    >
                      Maksimal {formatRupiah(effectiveMaxAmount)}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="approval-discount-reason"
                      className="block text-xs font-bold text-[#1F1633]"
                    >
                      Alasan diskon (opsional)
                    </label>
                    <input
                      id="approval-discount-reason"
                      type="text"
                      value={discountNote}
                      onChange={(e) => handleTitleCaseChange(e, setDiscountNote)}
                      placeholder="Contoh: Promo member, kompensasi pesanan..."
                      className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/75 focus:outline-none focus:border-[#6D28D9] transition-colors"
                    />
                  </div>
                </div>
              )}

              {requireReason && (
                <div className="space-y-2">
                  <label
                    htmlFor="supervisor-reason-field"
                    className="block text-xs font-bold text-[#1F1633]"
                  >
                    {reasonLabel}
                  </label>
                  {hasReasonOptions && (
                    <select
                      id="supervisor-reason-field"
                      value={selectedReason}
                      onChange={(e) => setSelectedReason(e.target.value)}
                      className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3 py-2.5 text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9] transition-colors"
                    >
                      {reasonOptions!.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  )}
                  {isCustomReasonActive && (
                    <input
                      id={hasReasonOptions ? undefined : 'supervisor-reason-field'}
                      type="text"
                      value={customReason}
                      onChange={(e) => handleTitleCaseChange(e, setCustomReason)}
                      placeholder="Tuliskan alasan..."
                      aria-label={reasonLabel}
                      className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/75 focus:outline-none focus:border-[#6D28D9] transition-colors"
                    />
                  )}
                </div>
              )}

              {!skipPin && (
                <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl p-3 text-xs text-[#6B6080] leading-relaxed">
                  Permintaan akan langsung muncul di Portal Supervisor. Tidak perlu memasukkan PIN di layar kasir.
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="mt-5 w-full py-3 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] disabled:opacity-45 disabled:pointer-events-none active:scale-[0.99] transition-all"
            >
              {confirmLabel}
            </button>
          </>
        )}

        {/* MODE: WAITING */}
        {!skipPin && mode === 'waiting' && activeRequest && (
          <div className="flex flex-col items-center text-center pt-1">
            <div className="relative w-14 h-14 rounded-full bg-[#FEF3C7] text-[#B45309] flex items-center justify-center mb-3">
              <Loader2 className="w-7 h-7 animate-spin" />
              <Clock className="w-3.5 h-3.5 absolute" />
            </div>
            <h2
              id="supervisor-approval-modal-title"
              className="text-lg font-bold text-[#1F1633] tracking-tight"
            >
              Menunggu Persetujuan Supervisor
            </h2>
            <p className="mt-1 text-xs text-[#6B6080]">
              Permintaan berlaku hingga{' '}
              <span className="font-bold text-[#B45309] tabular-nums">
                {formatCountdown(remainingMs)}
              </span>
            </p>

            <div className="mt-5 w-full rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] p-4 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B6080]">Pesanan</span>
                <span className="font-bold text-[#1F1633]">{activeRequest.orderLabel}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B6080]">Jenis Aksi</span>
                <span
                  className={`font-bold ${
                    activeRequest.type === 'void' ? 'text-[#BE123C]' : 'text-[#6D28D9]'
                  }`}
                >
                  {actionLabel}
                </span>
              </div>
              {activeRequest.type === 'discount' && typeof activeRequest.requestedDiscount === 'number' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B6080]">Nominal Diskon</span>
                  <span className="font-bold text-[#2E1065] tabular-nums">
                    {formatRupiah(activeRequest.requestedDiscount)}
                  </span>
                </div>
              )}
              {activeRequest.type === 'void' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B6080]">Total Transaksi</span>
                  <span className="font-bold text-[#2E1065] tabular-nums">
                    {formatRupiah(activeRequest.orderTotal)}
                  </span>
                </div>
              )}
              {activeRequest.reason && (
                <div className="pt-1 border-t border-[#E9E4F5] flex items-start justify-between gap-2">
                  <span className="text-[#6B6080] shrink-0">Alasan</span>
                  <span className="font-medium text-[#1F1633] text-right">
                    {activeRequest.reason}
                  </span>
                </div>
              )}
            </div>

            {requestType === 'void' ? (
              <div className="mt-5 w-full space-y-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-sm font-bold text-[#1F1633] transition-colors"
                >
                  Tutup Sementara
                </button>
                <button
                  type="button"
                  onClick={handleCancelRequest}
                  className="w-full py-2 text-xs font-semibold text-[#BE123C] hover:text-[#9F1239] transition-colors"
                >
                  Batalkan Permintaan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleCancelRequest}
                className="mt-5 w-full py-2.5 px-4 rounded-xl border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-sm font-bold text-[#BE123C] transition-colors"
              >
                Batalkan Permintaan
              </button>
            )}
          </div>
        )}

        {/* MODE: REJECTED */}
        {!skipPin && mode === 'rejected' && (
          <div className="flex flex-col items-center text-center pt-1">
            <div className="w-12 h-12 rounded-full bg-[#FFE4E6] text-[#BE123C] flex items-center justify-center mb-3">
              <XCircle className="w-6 h-6" />
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFE4E6] text-[#BE123C] text-xs font-bold mb-2">
              Permintaan Ditolak
            </span>
            <h2
              id="supervisor-approval-modal-title"
              className="text-lg font-bold text-[#1F1633] tracking-tight"
            >
              {orderLabel}
            </h2>
            {activeRequest?.rejectionNote && (
              <div className="mt-3 w-full rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-3 text-xs text-[#BE123C] leading-relaxed">
                <span className="font-bold">Catatan Supervisor: </span>
                {activeRequest.rejectionNote}
              </div>
            )}
            <div className="mt-5 w-full grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleResubmit}
                className="py-2.5 px-3 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold transition-colors"
              >
                Ajukan Ulang
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="py-2.5 px-3 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-sm font-semibold text-[#1F1633] transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {/* MODE: EXPIRED */}
        {!skipPin && mode === 'expired' && (
          <div className="flex flex-col items-center text-center pt-1">
            <div className="w-12 h-12 rounded-full bg-[#FEF3C7] text-[#B45309] flex items-center justify-center mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2
              id="supervisor-approval-modal-title"
              className="text-lg font-bold text-[#1F1633] tracking-tight"
            >
              Permintaan Kedaluwarsa
            </h2>
            <p className="mt-1.5 text-sm text-[#6B6080] leading-relaxed">
              Permintaan kedaluwarsa (melebihi 5 menit).
            </p>
            <div className="mt-5 w-full grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleResubmit}
                className="py-2.5 px-3 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold transition-colors"
              >
                Ajukan Ulang
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="py-2.5 px-3 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-sm font-semibold text-[#1F1633] transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
