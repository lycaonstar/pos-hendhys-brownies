import { useEffect } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Batal',
  variant = 'primary',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const isDanger = variant === 'danger';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#1F1633]/50 backdrop-blur-sm"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-description"
    >
      <div
        className="max-w-[380px] w-full rounded-2xl border border-[#E9E4F5] bg-white p-6 shadow-2xl text-center font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`mx-auto mb-4 w-12 h-12 rounded-full flex items-center justify-center ${
            isDanger ? 'bg-[#FFF1F2] text-[#BE123C]' : 'bg-[#F3E8FF] text-[#6D28D9]'
          }`}
        >
          {isDanger ? (
            <Trash2 className="w-5 h-5" />
          ) : (
            <AlertTriangle className="w-5 h-5" />
          )}
        </div>

        <h3
          id="confirm-modal-title"
          className="text-lg font-bold text-[#1F1633] leading-snug"
        >
          {title}
        </h3>
        <p
          id="confirm-modal-description"
          className="mt-2 text-sm text-[#6B6080] leading-relaxed"
        >
          {description}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl font-semibold text-sm border border-[#E9E4F5] bg-white text-[#1F1633] hover:bg-[#F8F7FC] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] rounded-xl font-semibold text-sm text-white transition-colors ${
              isDanger
                ? 'bg-[#BE123C] hover:bg-[#9F1239]'
                : 'bg-[#6D28D9] hover:bg-[#5B21B6]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
