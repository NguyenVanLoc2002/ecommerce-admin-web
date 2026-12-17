import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatRelativeTime, toISODateString } from './formatDate';
import { formatMoney } from './formatMoney';
import { formatPercentagePoints, formatQuantity, formatRecordId } from './displayFormat';

describe('Indigo display format', () => {
  it('uses Vietnam dates for display and preserves UTC serialization for API dates', () => {
    const instant = new Date('2026-12-16T18:30:00Z');
    expect(formatDate(instant)).toBe('17/12/2026');
    expect(formatDateTime(instant)).toMatch(/01:30.*17\/12\/2026/);
    expect(toISODateString(instant)).toBe('2026-12-16');
  });

  it.each([
    '2026-12-16T18:30:00Z',
    '2026-12-17T01:30:00+07:00',
    '2026-12-16T13:30:00-05:00',
    '2026-12-16T18:30:00.123456',
  ])('renders the same Vietnam time for %s', (input) => {
    expect(formatDateTime(input)).toMatch(/01:30.*17\/12\/2026/);
  });

  it('preserves a calendar-only date without inventing a time', () => {
    expect(formatDateTime('2026-12-16')).toBe('16/12/2026');
    expect(formatDate('2026-02-31')).toBe('—');
  });

  it('formats numeric values without replacing missing data with zero', () => {
    expect(formatQuantity(1200.5)).toBe('1.200,5');
    expect(formatPercentagePoints(12.5)).toBe('12,5%');
    expect(formatMoney(0)).toBe('0\u00a0₫');
    expect(formatMoney(null)).toBe('—');
    expect(formatQuantity(NaN)).toBe('—');
    expect(formatRelativeTime('invalid')).toBe('—');
    expect(formatRecordId('000123')).toBe('000123');
  });
});
