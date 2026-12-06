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
    message: 'Enter a year from 1000 to 9999.',
  });
const optionalDate = dateSchema.or(z.literal(''));
const count = z
  .string()
  .regex(/^\d{1,19}$/, 'Enter a whole number of at most 19 digits.')
  .refine(
    (value) => /^\d{1,19}$/.test(value) && BigInt(value) <= 9223372036854775807n,
    'Order count is too large.',
  )
  .or(z.literal(''));
const money = z
  .string()
  .regex(/^\d{1,38}(\.\d{1,2})?$/, 'Enter up to 38 digits and 2 decimal places.')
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
      'End date must be after the start date.',
    ],
    [
      'minSuccessfulPurchases',
      'maxSuccessfulPurchases',
      (min: string, max: string) => BigInt(min) > BigInt(max),
      'Maximum orders must be at least the minimum.',
    ],
    [
      'minNetCollected',
      'maxNetCollected',
      (min: string, max: string) => minorUnits(min) > minorUnits(max),
      'Maximum spend must be at least the minimum.',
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
          message: 'Enter an end date after the start date.',
        });
      }
      return;
    }

    const [year, month, day] = from.split('-').map(Number);
    if (day !== 1 || (period === 'QUARTER' && (month - 1) % 3 !== 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Use the first day of the selected month or quarter.',
      });
    } else if (year === 9999 && month + (period === 'MONTH' ? 1 : 3) > 12) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'The end of the period must be within year 9999.',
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
  programId: z.string().trim().uuid('Enter a valid offer program UUID.').or(z.literal('')),
  scope: z.enum(['PROGRAM', 'COHORT']),
});
export type OfferFilters = z.infer<typeof offerFilterSchema>;
