import { AxiosError } from 'axios';
import { describe, expect, it } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { promotionSchema } from '../schemas/promotionSchema';
import { promotionRuleSchema } from '../schemas/promotionRuleSchema';
import { promotionSchedule, promotionWriteFailure, vietnamInputToWire, wireToVietnamInput } from '../lib/promotionPresentation';
import type { Promotion } from '../types/promotion.types';

const input = {
  name: 'Ưu đãi mùa lạnh',
  discountType: 'PERCENTAGE',
  discountValue: '25.25',
  maxDiscountAmount: '120000',
  minimumOrderAmount: 0,
  scope: 'ORDER',
  startDate: '2026-12-01T03:00',
  endDate: '2026-12-31T13:00',
  usageLimit: 20,
};
const ref = {
  ...input, discountType: 'PERCENTAGE', scope: 'ORDER', discountValue: 25.25, maxDiscountAmount: 120_000,
  id: 'promotion-id', description: '', usageCount: 0, active: true, isDeleted: false,
};

describe('promotion form and scheduling', () => {
  it('preserves UTC LocalDateTime on the wire with Vietnamese inputs', () => {
    expect(wireToVietnamInput('2026-12-01T22:01:21.173')).toEqual({ date: '02/12/2026', time: '05:01' });
    expect(vietnamInputToWire('02/12/2026', '05:01')).toBe('2026-12-01T22:01');
    expect(vietnamInputToWire('29/02/2027', '05:01')).toBe('');
    expect(vietnamInputToWire('29/02/2028', '23:59')).toBe('2028-02-29T16:59');
    expect(vietnamInputToWire('29/02/2028', '24:00')).toBe('');
    expect(vietnamInputToWire('31/11/2026', '05:01')).toBe('');
  });

  it('validates fields without calculating checkout discounts', () => {
    expect(promotionSchema.parse(input)).toMatchObject({ discountValue: 25.25, maxDiscountAmount: 120000, minimumOrderAmount: 0 });
    for (const invalid of [
      { discountValue: '100.01' }, { discountValue: '-1' }, { maxDiscountAmount: 0 },
      { minimumOrderAmount: -1 }, { discountValue: 1.234 }, { usageLimit: 1.5 },
      { usageLimit: 2147483648 }, { endDate: input.startDate }, { name: '   ' },
      { description: 'x'.repeat(2001) },
    ]) expect(promotionSchema.safeParse({ ...input, ...invalid }).success).toBe(false);
    expect(promotionSchema.parse({ ...input, usageLimit: '' }).usageLimit).toBeUndefined();
  });

  it('separates active and deleted flags from schedule and capacity', () => {
    const base = ref as Promotion;
    const start = Date.parse('2026-12-01T03:00:00Z');
    const end = Date.parse('2026-12-31T13:00:00Z');
    expect(promotionSchedule(base, start - 1)).toBe('Chưa đến kỳ');
    expect(promotionSchedule(base, start)).toBe('Trong kỳ hiệu lực');
    expect(promotionSchedule(base, end)).toBe('Trong kỳ hiệu lực');
    expect(promotionSchedule(base, end + 1)).toBe('Hết hạn');
    expect(promotionSchedule({ ...base, usageCount: 20 }, start)).toBe('Hết lượt');
    expect(promotionSchedule({ ...base, active: false }, start)).toBeNull();
    expect(promotionSchedule({ ...base, isDeleted: true }, start)).toBeNull();
  });

  it('validates rule families against actual checkout shapes', () => {
    expect(promotionRuleSchema.safeParse({ ruleType: 'SPECIFIC_PRODUCTS', ruleValue: '1004' }).success).toBe(false);
    expect(promotionRuleSchema.safeParse({
      ruleType: 'SPECIFIC_PRODUCTS', ruleValue: '45000000-0000-4000-8000-000000000008, 55000000-0000-4000-8000-000000000005',
    }).success).toBe(true);
    expect(promotionRuleSchema.safeParse({ ruleType: 'MIN_ORDER_AMOUNT', ruleValue: '-1' }).success).toBe(false);
    expect(promotionRuleSchema.safeParse({ ruleType: 'FIRST_ORDER', ruleValue: 'true' }).success).toBe(true);
  });

  it('requires reconciliation for 409 and ambiguous writes', () => {
    expect(promotionWriteFailure(new AppError({ success: false, code: 'CONCURRENT_MODIFICATION', message: '', path: '', timestamp: '' }))).toMatchObject({ blocked: true });
    const timeout = promotionWriteFailure(new AxiosError('timeout', 'ECONNABORTED'));
    expect(timeout.blocked).toBe(true);
    expect(timeout.message).toContain('Chưa xác định');
    expect(promotionWriteFailure(new AppError({ success: false, code: 'BAD_REQUEST', message: '', path: '', timestamp: '' })).blocked).toBe(false);
  });
});
