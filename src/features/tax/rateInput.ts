import type { TaxRate } from './taxService';

export function parsePercent(value: string) {
  const text = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,6})?$/.test(text) || Number(text) > 100) return null;
  return Number((Number(text) / 100).toFixed(8));
}
export function formatPercent(rate: number) {
  return Number((rate * 100).toFixed(6))
    .toString()
    .replace('.', ',');
}
export function validPeriods(rows: TaxRate[]) {
  const sorted = [...rows].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return (
    sorted.length > 0 &&
    sorted.every(({ effectiveFrom: start, effectiveUntil: end }, i) => {
      const previous = sorted[i - 1];
      return Boolean(
        start &&
        (!end || end > start) &&
        (!previous || (previous.effectiveUntil && previous.effectiveUntil <= start)),
      );
    })
  );
}
