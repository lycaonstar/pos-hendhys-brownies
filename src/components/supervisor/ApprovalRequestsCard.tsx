import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  APPROVAL_STORAGE_KEY,
  approveApprovalRequest,
  getApprovalRequests,
  rejectApprovalRequest,
  type ApprovalRequest,
} from '../../utils/approvalService';
import { formatRupiah } from '../../utils/currencyUtils';
import { handleTitleCaseChange, toTitleCase } from '../../utils/textFormat';

interface ApprovalRequestsCardProps {
  onResolved?: () => void;
}

function formatTimeHHMM(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function ApprovalRequestsCard({ onResolved }: ApprovalRequestsCardProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [pendingRequests, setPendingRequests] = useState<ApprovalRequest[]>(() =>
    getApprovalRequests().filter((item) => item.status === 'pending'),
  );
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');

  const refreshRequests = useCallback(() => {
    setPendingRequests(getApprovalRequests().filter((item) => item.status === 'pending'));
  }, []);

  useEffect(() => {
    refreshRequests();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === APPROVAL_STORAGE_KEY || event.key === null) {
        refreshRequests();
      }
    };

    window.addEventListener('storage', handleStorage);
    const intervalId = window.setInterval(refreshRequests, 1500);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.clearInterval(intervalId);
    };
  }, [refreshRequests]);

  const handleApprove = (req: ApprovalRequest) => {
    const supervisorName = user?.name || 'Supervisor';
    const result = approveApprovalRequest(req.id, supervisorName);

    if (!result) {
      showToast('Permintaan sudah tidak berlaku atau telah diproses.', 'warning');
      refreshRequests();
      return;
    }

    if (rejectingId === req.id) {
      setRejectingId(null);
      setRejectionNote('');
    }

    refreshRequests();
    onResolved?.();

    const actionLabel = req.type === 'void' ? 'Void transaksi' : 'Diskon manual';
    showToast(`${actionLabel} untuk ${req.orderLabel} berhasil disetujui.`, 'success');
  };

  const handleStartReject = (id: string) => {
    setRejectingId((prev) => (prev === id ? null : id));
    setRejectionNote('');
  };

  const handleConfirmReject = (req: ApprovalRequest) => {
    const supervisorName = user?.name || 'Supervisor';
    const result = rejectApprovalRequest(req.id, supervisorName, toTitleCase(rejectionNote.trim()));

    if (!result) {
      showToast('Permintaan sudah tidak berlaku atau telah diproses.', 'warning');
      refreshRequests();
      return;
    }

    setRejectingId(null);
    setRejectionNote('');
    refreshRequests();
    onResolved?.();
    showToast(`Permintaan ${req.orderLabel} ditolak.`, 'info');
  };

  if (pendingRequests.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E9E4F5] bg-white px-4 py-3 text-sm text-[#6B6080] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-4 h-4 text-[#6D28D9] shrink-0" />
          <span className="font-semibold text-[#1F1633] truncate">
            Permintaan Persetujuan Kasir
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#059669] text-[11px] font-bold whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Tidak ada yang menunggu
        </span>
      </div>
    );
  }

  return (
    <section
      aria-label="Permintaan persetujuan kasir"
      className="rounded-2xl border-2 border-[#E5C158] bg-white p-5 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="text-base font-extrabold text-[#1F1633] truncate">
            Permintaan Persetujuan
          </h2>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-bold tabular-nums whitespace-nowrap shrink-0">
          {pendingRequests.length} Menunggu
        </span>
      </div>

      <div className="divide-y divide-[#E9E4F5]">
        {pendingRequests.map((req) => {
          const isVoid = req.type === 'void';
          const isRejectingThis = rejectingId === req.id;

          return (
            <div key={req.id} className="py-3.5 first:pt-1 last:pb-0 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        isVoid
                          ? 'bg-[#FFE4E6] text-[#BE123C]'
                          : 'bg-[#F3E8FF] text-[#6D28D9]'
                      }`}
                    >
                      {isVoid ? 'Void Transaksi' : 'Diskon Manual'}
                    </span>
                    <span className="text-sm font-bold text-[#1F1633]">{req.orderLabel}</span>
                    <span className="text-xs text-[#6B6080] tabular-nums">
                      • {formatTimeHHMM(req.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-[#2E1065] tabular-nums">
                    {isVoid
                      ? formatRupiah(req.orderTotal)
                      : `Diskon ${formatRupiah(req.requestedDiscount ?? 0)} dari ${formatRupiah(req.orderTotal)}`}
                  </p>

                  <p className="text-xs text-[#6B6080]">
                    Kasir: <span className="font-semibold text-[#1F1633]">{req.cashierName}</span>
                    {req.reason ? (
                      <>
                        {' '}
                        • Alasan: <span className="text-[#1F1633]">{req.reason}</span>
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartReject(req.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-xs font-bold text-[#BE123C] transition-colors whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Tolak
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprove(req)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
                  >
                    Setujui
                  </button>
                </div>
              </div>

              {isRejectingThis && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={rejectionNote}
                    onChange={(e) => handleTitleCaseChange(e, setRejectionNote)}
                    placeholder="Alasan penolakan (opsional)"
                    aria-label="Alasan penolakan"
                    className="flex-1 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3 py-2 text-xs text-[#1F1633] placeholder:text-[#6B6080]/75 focus:outline-none focus:border-[#BE123C]"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(null);
                        setRejectionNote('');
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-[#6B6080] hover:text-[#1F1633] transition-colors"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmReject(req)}
                      className="px-3.5 py-2 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      Konfirmasi Tolak
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
