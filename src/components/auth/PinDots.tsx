import { Lock } from 'lucide-react';
import { PIN_LENGTH } from '../../services/authService';
import type { UserRole } from '../../types/auth';

interface PinDotsProps {
  length: number;
  role: UserRole;
  isError: boolean;
  isShaking: boolean;
  errorMessage: string | null;
  lockRemainingSec: number;
}

export function PinDots({
  length,
  role,
  isError,
  isShaking,
  errorMessage,
  lockRemainingSec,
}: PinDotsProps) {
  const isLocked = lockRemainingSec > 0;
  const isSupervisor = role === 'supervisor';

  return (
    <div className="flex flex-col items-center gap-2 py-0.5 tall:py-1">
      {isLocked ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-error tabular-nums text-center">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Terkunci sementara • Coba lagi dalam {lockRemainingSec} dtk</span>
        </span>
      ) : errorMessage ? (
        <span className="text-xs font-medium text-error tabular-nums text-center">
          {errorMessage}
        </span>
      ) : (
        <span className="text-xs font-medium text-slate-purple tabular-nums">
          Masukkan {PIN_LENGTH} Digit PIN
        </span>
      )}

      <div
        role="status"
        aria-live="polite"
        aria-label={`${length} dari ${PIN_LENGTH} digit PIN terisi`}
        className={`flex items-center justify-center gap-3.5 py-0.5 ${
          isShaking ? 'animate-pin-shake' : ''
        }`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, idx) => {
          const isFilled = idx < length;
          let dotClass = 'border-primary-tonal-border bg-transparent';

          if (isLocked) {
            dotClass = 'border-error/45 bg-error/10';
          } else if (isError) {
            dotClass = isFilled
              ? 'border-error bg-error scale-105'
              : 'border-error/60 bg-error/10';
          } else if (isFilled) {
            dotClass = isSupervisor
              ? 'border-royal-amethyst bg-royal-amethyst ring-2 ring-champagne-gold/45 scale-110'
              : 'border-royal-amethyst bg-royal-amethyst scale-105';
          }

          return (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-100 ease-out ${dotClass}`}
            />
          );
        })}
      </div>
    </div>
  );
}
