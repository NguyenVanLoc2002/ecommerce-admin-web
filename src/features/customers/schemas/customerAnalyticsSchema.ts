import { z } from 'zod';
import {
  COHORT_PERIODS,
  CUSTOMER_SEGMENTS,
  type RepeatPurchaseFilter,
} from '../types/customerAnalytics.types';

const dateSchema = z
  .string()
  .date()
  .refine((value) => Number(value.slice(0, 4)) >= 1000, {
    message: 'Nhập năm từ 1000 đến 9999.',
  });
const optionalDate = dateSchema.or(z.literal(''));
const count = z
  .string()
  .regex(/^\d{1,19}$/, 'Nhập số nguyên có tối đa 19 chữ số.')
  .refine(
    (value) => /^\d{1,19}$/.test(value) && BigInt(value) <= 9223372036854775807n,
    'Số lượng đơn vượt giới hạn.',
  )
  .or(z.literal(''));
const money = z
  .string()
  .regex(/^\d{1,38}(\.\d{1,2})?$/, 'Nhập tối đa 38 chữ số và 2 chữ số thập phân.')
  .or(z.literal(''));

function minorUnits(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(2, '0'));
}

const segmentFields = z.object({
  segment: z.enum(CUSTOMER_SEGMENTS).or(z.literal('')),
  lastPurchaseFrom: optionalDate,
  lastPurchaseTo: optionalDate,
  minSuccessfulPurchases: count,
  maxSuccessfulPurchases: count,
  minNetCollected: money,
  maxNetCollected: money,
});

export const segmentFilterSchema = segmentFields.superRefine((filters, ctx) => {
  const ranges = [
    [
      'lastPurchaseFrom',
      'lastPurchaseTo',
      (from: string, to: string) => from >= to,
      'Ngày kết thúc phải sau ngày bắt đầu.',
    ],
    [
      'minSuccessfulPurchases',
      'maxSuccessfulPurchases',
      (min: string, max: string) => BigInt(min) > BigInt(max),
      'Số đơn tối đa phải lớn hơn hoặc bằng số đơn tối thiểu.',
    ],
    [
      'minNetCollected',
      'maxNetCollected',
      (min: string, max: string) => minorUnits(min) > minorUnits(max),
      'Chi tiêu tối đa phải lớn hơn hoặc bằng chi tiêu tối thiểu.',
    ],
  ] as const;

  for (const [from, to, invalidOrder, message] of ranges) {
    const min = filters[from];
    const max = filters[to];
    if (
      min &&
      max &&
      segmentFields.shape[from].safeParse(min).success &&
      segmentFields.shape[to].safeParse(max).success &&
      invalidOrder(min, max)
    ) {
      ctx.addIssue({ code: 'custom', path: [to], message });
    }
  }
});

export type SegmentFilters = z.infer<typeof segmentFilterSchema>;
export type SegmentRequest = SegmentFilters & { page: number; size: number };

export const defaultSegmentFilters: SegmentFilters = {
  segment: '',
  lastPurchaseFrom: '',
  lastPurchaseTo: '',
  minSuccessfulPurchases: '',
  maxSuccessfulPurchases: '',
  minNetCollected: '',
  maxNetCollected: '',
};

export const cohortFilterSchema = z
  .object({
    period: z.enum(COHORT_PERIODS),
    from: dateSchema,
    to: z.string(),
  })
  .superRefine(({ period, from, to }, ctx) => {
    if (period === 'CUSTOM') {
      if (!dateSchema.safeParse(to).success || to <= from) {
        ctx.addIssue({
          code: 'custom',
          path: ['to'],
          message: 'Chọn ngày kết thúc sau ngày bắt đầu.',
        });
      }
      return;
    }

    const [year, month, day] = from.split('-').map(Number);
    if (day !== 1 || (period === 'QUARTER' && (month - 1) % 3 !== 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Chọn ngày đầu tiên của tháng hoặc quý.',
      });
    } else if (year === 9999 && month + (period === 'MONTH' ? 1 : 3) > 12) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Ngày kết thúc kỳ phải nằm trong năm 9999 trở về trước.',
      });
    }
  });

export type CohortFilters = z.infer<typeof cohortFilterSchema>;

export function defaultCohortFilters(): CohortFilters {
  const yearMonth = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  return { period: 'MONTH', from: yearMonth + '-01', to: '' };
}

export function cohortRequest({ period, from, to }: CohortFilters): RepeatPurchaseFilter {
  return period === 'CUSTOM' ? { period, from, to } : { period, from };
}

export const offerFilterSchema = z.object({
  programId: z.string().trim().uuid('Mã chương trình ưu đãi chưa đúng định dạng.').or(z.literal('')),
  scope: z.enum(['PROGRAM', 'COHORT']),
});
export type OfferFilters = z.infer<typeof offerFilterSchema>;
