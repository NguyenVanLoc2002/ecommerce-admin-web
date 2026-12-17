export const DISPLAY_LOCALE = 'vi-VN';
export const DISPLAY_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const MISSING_VALUE = '—';

const quantityFormatter = new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 20 });
const percentFormatter = new Intl.NumberFormat(DISPLAY_LOCALE, {
  style: 'percent',
  maximumFractionDigits: 2,
});

export function formatQuantity(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? quantityFormatter.format(value) : MISSING_VALUE;
}

export function formatPercentagePoints(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? percentFormatter.format(value / 100) : MISSING_VALUE;
}

export function formatRecordId(value: number | string | null | undefined): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : MISSING_VALUE;
  return value?.trim() ? value : MISSING_VALUE;
}
