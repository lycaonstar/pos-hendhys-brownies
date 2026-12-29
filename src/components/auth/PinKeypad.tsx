interface PinKeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  disabled?: boolean;
}

const DIGIT_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

export function PinKeypad({
  onDigit,
  onBackspace,
  onClear,
  disabled = false,
}: PinKeypadProps) {
  const digitButtonClass =
    'h-11 tall:h-[52px] rounded-xl bg-lavender-mist hover:bg-primary-soft active:scale-95 border border-subtle-divider text-charcoal-purple text-xl font-semibold tabular-nums select-none transition-all duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst disabled:opacity-50 disabled:pointer-events-none';

  const actionButtonClass =
    'h-11 tall:h-[52px] rounded-xl bg-crisp-white hover:bg-primary-soft active:scale-95 border border-subtle-divider text-slate-purple hover:text-charcoal-purple text-[15px] font-semibold select-none transition-all duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst disabled:opacity-50 disabled:pointer-events-none';

  return (
    <div role="group" aria-label="Keypad Numerik PIN" className="grid grid-cols-3 gap-2 tall:gap-3">
      {DIGIT_ROWS.flat().map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          onClick={() => onDigit(digit)}
          className={digitButtonClass}
        >
          {digit}
        </button>
      ))}

      <button
        type="button"
        disabled={disabled}
        onClick={onBackspace}
        className={actionButtonClass}
      >
        Hapus
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onDigit('0')}
        className={digitButtonClass}
      >
        0
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={onClear}
        className={actionButtonClass}
      >
        Clear
      </button>
    </div>
  );
}
