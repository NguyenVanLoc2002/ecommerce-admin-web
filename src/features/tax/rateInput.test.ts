import { it, expect } from 'vitest';
import { formatPercent, parsePercent, validPeriods } from './rateInput';
it('retains VAT precision and rejects invalid percentages', () => {
  expect(parsePercent('7,500001')).toBe(0.07500001);
  expect(formatPercent(0.07500001)).toBe('7,500001');
  expect(parsePercent('100')).toBe(1);
  expect(parsePercent('0')).toBe(0);
  for (const value of ['', '100.000001', '-1', '1e2', '7,0000001'])
    expect(parsePercent(value)).toBeNull();
});
it('matches exclusive end dates on unsorted periods', () => {
  const first = {
    fraction: 0,
    active: true,
    effectiveFrom: '2026-01-01',
    effectiveUntil: '2026-02-01',
  };
  const next = { ...first, effectiveFrom: '2026-02-01', effectiveUntil: null };
  expect(validPeriods([next, first])).toBe(true);
  expect(validPeriods([first, first])).toBe(false);
  expect(validPeriods([{ ...first, effectiveUntil: null }, next])).toBe(false);
});
