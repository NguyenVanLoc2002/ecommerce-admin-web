import { z } from 'zod';
import { parseVoucherDay } from '../lib/voucherModel';
import { voucherWindow } from '../lib/voucherEditor';
import type { Voucher } from '../types/voucher.types';

const optionalPositiveInt = z.preprocess(
  (v) => (v === '' || v == null ? undefined : Number(v)),
  z.number({ invalid_type_error: 'Nhập số nguyên dương.' }).int('Nhập số nguyên.')
    .min(1, 'Giới hạn phải từ 1.').max(2147483647, 'Giới hạn tối đa là 2.147.483.647.').optional(),
);
const day = z.string().refine((value) => Boolean(parseVoucherDay(value)), 'Nhập ngày hợp lệ theo dd/mm/yyyy.');
const time = z.string().refine((value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.trim()), 'Nhập giờ hợp lệ theo HH:mm.');

const draftSchema = z.object({
  code: z.string().trim().max(100, 'Mã tối đa 100 ký tự.')
    .regex(/^[A-Za-z0-9_-]*$/, 'Chỉ dùng chữ cái, chữ số, dấu gạch dưới và dấu gạch ngang.'),
  promotionId: z.string().uuid('Chọn một khuyến mãi.'),
  usageLimit: optionalPositiveInt,
  usageLimitPerUser: optionalPositiveInt,
  startDay: day,
  startTime: time,
  endDay: day,
  endTime: time,
  active: z.boolean(),
});
export function voucherSchema(voucher?: Voucher) {
  return draftSchema.superRefine((data, ctx) => {
    const [start, end] = voucherWindow(data, voucher);
    if (!start || !end) {
      if (!start && parseVoucherDay(data.startDay)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startTime'], message: 'Kiểm tra ngày và giờ bắt đầu.' });
      }
      if (!end && parseVoucherDay(data.endDay)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'Kiểm tra ngày và giờ kết thúc.' });
      }
    } else if (Date.parse(`${end}Z`) <= Date.parse(`${start}Z`)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDay'], message: 'Kết thúc phải sau thời điểm bắt đầu.' });
    }
  });
}

export type VoucherFormValues = z.infer<typeof draftSchema>;
