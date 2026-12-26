import { describe, expect, it } from 'vitest';
import { availableAction, compareMoney, decimalMoney, refundMoney } from './refundPresentation';
import type { RefundCase, RefundCapabilities } from './refundCaseService';

describe('F08 financial UI boundaries', () => {
  it('preserves source currency and decimal precision; never derives exchange rate', () => {
    expect(refundMoney('1234567.8900', 'USD')).toBe('1.234.567,8900 USD');
    expect(refundMoney('100000', 'VND')).toBe('100.000 VND');
    expect(refundMoney('100000')).toBe('Chưa có dữ liệu');
    expect(refundMoney(null, 'VND')).toBe('Chưa có dữ liệu');
  });
  it('compares positive exact decimal strings without float rounding', () => {
    expect(decimalMoney('0.00')).toBe(false);
    expect(decimalMoney('-5')).toBe(false);
    expect(decimalMoney('0.0001')).toBe(true);
    expect(decimalMoney('1e3')).toBe(false);
    expect(compareMoney('9007199254740993.01', '9007199254740993.00')).toBe(1);
    expect(compareMoney('5.0000', '5')).toBe(0);
  });
  it('requires server current capabilities + per-object action; no role-based fallback', () => {
    const caps: RefundCapabilities = {
      enabled: true,
      canRead: true,
      canRequest: true,
      canExecute: true,
      canApprove: true,
      canVerify: true,
    };
    const record = { allowedActions: ['approve'] } as RefundCase;
    expect(availableAction(record, caps, 'verify')).toBe(false);
    expect(availableAction(record, caps, 'approve')).toBe(true);
    expect(availableAction(record, { ...caps, enabled: false }, 'approve')).toBe(false);
    expect(availableAction(record, { ...caps, canRead: false }, 'approve')).toBe(false);
    expect(availableAction(record, { ...caps, canApprove: false }, 'approve')).toBe(false);
  });
});
