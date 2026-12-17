import { DISPLAY_LOCALE, MISSING_VALUE } from './displayFormat';

const VND_FORMATTER = new Intl.NumberFormat(DISPLAY_LOCALE, {
  style: 'currency',
  currency: 'VND',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const USD_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(amount: number | null | undefined, currency: 'VND' | 'USD' = 'VND'): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return MISSING_VALUE;
  if (currency === 'VND') return VND_FORMATTER.format(amount);
  return USD_FORMATTER.format(amount);
}

export function formatMoneyCompact(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(1)}B ₫`;
  }
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)}M ₫`;
  }
  if (amount >= 1_000) {
    return `${(amount / 1_000).toFixed(0)}K ₫`;
  }
  return formatMoney(amount);
}
