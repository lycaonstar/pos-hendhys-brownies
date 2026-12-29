export function getTaxAmount(
  basePrice: number,
  taxEnabled: boolean,
  taxRate: number,
): number {
  if (!taxEnabled || taxRate <= 0 || basePrice <= 0) return 0;
  return Math.round(basePrice * (taxRate / 100));
}

export function getPriceWithTax(
  basePrice: number,
  taxEnabled: boolean,
  taxRate: number,
): number {
  if (basePrice <= 0) return 0;
  return basePrice + getTaxAmount(basePrice, taxEnabled, taxRate);
}

export function formatTaxRateLabel(taxRate: number): string {
  if (!Number.isFinite(taxRate) || taxRate <= 0) return '0%';
  const normalized = Number(taxRate.toFixed(2));
  return `${String(normalized).replace('.', ',')}%`;
}
