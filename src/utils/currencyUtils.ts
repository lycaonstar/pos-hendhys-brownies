export function formatRupiahNumber(value: number): string {
  const rounded = Math.round(value);
  const absDigits = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-${absDigits}` : absDigits;
}

export function formatRupiah(value: number): string {
  const rounded = Math.round(value);
  if (rounded < 0) {
    return `-Rp ${formatRupiahNumber(Math.abs(rounded))}`;
  }
  return `Rp ${formatRupiahNumber(rounded)}`;
}

export function parseDigitsToNumber(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 0) return null;
  const clamped = digits.slice(0, 12);
  const parsed = Number(clamped);
  return Number.isFinite(parsed) ? parsed : null;
}
