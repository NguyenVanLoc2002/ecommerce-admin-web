import { describe, expect, it } from 'vitest';
import {
  cohortFilterSchema,
  cohortRequest,
  defaultSegmentFilters,
  offerFilterSchema,
  segmentFilterSchema,
} from '../schemas/customerAnalyticsSchema';

describe('customer analytics filters', () => {
  it('preserves zero and exact decimal bounds without converting them to JS numbers', () => {
    const filters = {
      ...defaultSegmentFilters,
      maxSuccessfulPurchases: '0',
      minNetCollected: '10000000000000000000000000000000000000.01',
      maxNetCollected: '10000000000000000000000000000000000000.02',
    };
    expect(segmentFilterSchema.parse(filters)).toEqual(filters);
    expect(
      segmentFilterSchema.safeParse({
        ...filters,
        maxNetCollected: filters.minNetCollected.slice(0, -1) + '0',
      }).success,
    ).toBe(false);
    expect(
      segmentFilterSchema.safeParse({ ...filters, maxSuccessfulPurchases: '9223372036854775808' })
        .success,
    ).toBe(false);
  });

  it('rejects inverted dates and counts and invalid server enums', () => {
    const parse = (filters: object) =>
      segmentFilterSchema.safeParse({ ...defaultSegmentFilters, ...filters }).success;
    expect(parse({ lastPurchaseFrom: '2026-02-01', lastPurchaseTo: '2026-02-01' })).toBe(false);
    expect(parse({ lastPurchaseFrom: '2026-02-29' })).toBe(false);
    expect(parse({ minSuccessfulPurchases: '2', maxSuccessfulPurchases: '1' })).toBe(false);
    expect(parse({ segment: 'INVALID' })).toBe(false);
  });

  it('only sends an exclusive end for a custom period and validates period boundaries', () => {
    expect(
      cohortRequest(
        cohortFilterSchema.parse({ period: 'QUARTER', from: '2026-10-01', to: '2026-11-01' }),
      ),
    ).toEqual({ period: 'QUARTER', from: '2026-10-01' });
    expect(
      cohortRequest(
        cohortFilterSchema.parse({ period: 'CUSTOM', from: '2026-10-02', to: '2026-11-01' }),
      ),
    ).toEqual({ period: 'CUSTOM', from: '2026-10-02', to: '2026-11-01' });
    expect(
      cohortFilterSchema.safeParse({ period: 'QUARTER', from: '2026-11-01', to: '' }).success,
    ).toBe(false);
    expect(
      cohortFilterSchema.safeParse({ period: 'CUSTOM', from: '2026-10-02', to: '' }).success,
    ).toBe(false);
  });

  it('requires a UUID before querying a program', () => {
    expect(
      offerFilterSchema.safeParse({ programId: 'arbitrary input', scope: 'PROGRAM' }).success,
    ).toBe(false);
    expect(
      offerFilterSchema.parse({
        programId: ' 72000000-0000-4000-8000-000000000500 ',
        scope: 'COHORT',
      }),
    ).toEqual({ programId: '72000000-0000-4000-8000-000000000500', scope: 'COHORT' });
  });
});
