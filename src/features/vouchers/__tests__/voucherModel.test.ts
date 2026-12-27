import { describe, expect, it } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { classifyVoucherWriteError, fromVoucherTimestamp, parseVoucherDay, toVoucherTimestamp, voucherEffect } from '../lib/voucherModel';
import { voucherFormDefaults, voucherPatch, voucherWindow } from '../lib/voucherEditor';
import { voucherSchema } from '../schemas/voucherSchema';
import type { Voucher } from '../types/voucher.types';

const fixtureVoucher: Voucher = {
  id: '86e69220-8b9a-4c3a-b761-7c77c71a6202',
  code: 'LOCEN130',
  promotionId: '2da36f6c-1c55-4438-8119-9be7ed34aa31',
  promotionName: 'Ưu đãi thử nghiệm',
  discountType: 'FIXED_AMOUNT',
  discountValue: 130000,
  maxDiscountAmount: null,
  minimumOrderAmount: 300000,
  usageLimit: 2,
  usageLimitPerUser: 1,
  usageCount: 1,
  startDate: '2026-12-19T17:10:25',
  endDate: '2026-12-20T16:59:55',
  createdAt: '2026-12-19T15:30:00',
  active: true,
};

const error = (code: string) => new AppError({ success: false, code, message: 'synthetic', path: '', timestamp: '' });

describe('Wave 5 voucher semantics', () => {
  it('converts Vietnam editor time to UTC LocalDateTime and validates real calendar dates', () => {
    expect(fromVoucherTimestamp('2026-12-19T17:10:25')).toEqual({ day: '20/12/2026', time: '00:10' });
    expect(toVoucherTimestamp('20/12/2026', '00:10')).toBe('2026-12-19T17:10:00');
    expect(parseVoucherDay('29/02/2024')).toBe('2024-02-29');
    expect(parseVoucherDay('29/02/2026')).toBeUndefined();
    expect(toVoucherTimestamp('20/12/2026', '24:01')).toBeUndefined();
  });

  it('uses separate runtime date/quota and enabled labels without inferring checkout eligibility', () => {
    const within = Date.parse('2026-12-20T00:01:00Z');
    expect(voucherEffect(fixtureVoucher, Date.parse('2026-12-19T17:10:24Z'))).toBe('Chưa đến kỳ');
    expect(voucherEffect(fixtureVoucher, within)).toBe('Trong kỳ · còn lượt');
    expect(voucherEffect({ ...fixtureVoucher, usageCount: 2 }, within)).toBe('Hết lượt');
    expect(voucherEffect({ ...fixtureVoucher, active: false }, within)).toBe('Đã ngừng sử dụng');
    expect(voucherEffect(fixtureVoucher, Date.parse('2026-12-20T17:00:00Z'))).toBe('Hết hạn');
  });

  it('rejects invalid dates and limits outside Backend Java int range', () => {
    const defaults = voucherFormDefaults(fixtureVoucher);
    for (const usageLimit of [-1, 0, 1.5, 2_147_483_648]) {
      expect(voucherSchema(fixtureVoucher).safeParse({ ...defaults, usageLimit }).success).toBe(false);
    }
    expect(voucherSchema(fixtureVoucher).safeParse({ ...defaults, endDay: '18/12/2026' }).success).toBe(false);
  });

  it('preserves original timestamp seconds and ignored null limits on PATCH', () => {
    const original = { ...fixtureVoucher, endDate: '2026-12-19T17:10:58' };
    const values = {
      ...voucherFormDefaults(original),
      active: false, usageLimit: undefined,
      code: 'NOT_SENT', promotionId: '9e1d74c8-efde-4d48-86a4-28e688a417c0',
    };
    expect(voucherSchema(original).safeParse(values).success).toBe(true);
    const [start, end] = voucherWindow(values, original);
    expect(start).toBe(original.startDate);
    expect(end).toBe(original.endDate);
    expect(voucherPatch(values, original, start!, end!)).toEqual({ active: false });
  });

  it('distinguishes duplicate code, concurrent transition, authorization and ambiguous transport failures', () => {
    expect(classifyVoucherWriteError(error('VOUCHER_CODE_ALREADY_EXISTS'))).toBe('duplicate');
    expect(classifyVoucherWriteError(error('CONCURRENT_MODIFICATION'))).toBe('conflict');
    expect(classifyVoucherWriteError(error('FORBIDDEN'))).toBe('forbidden');
    expect(classifyVoucherWriteError(error('INTERNAL_SERVER_ERROR'))).toBe('uncertain');
    expect(classifyVoucherWriteError({ isAxiosError: true, code: 'ECONNABORTED' })).toBe('uncertain');
  });
});
