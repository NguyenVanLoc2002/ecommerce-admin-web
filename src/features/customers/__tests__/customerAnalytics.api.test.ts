// @vitest-environment node

import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse } from '@/shared/types/api.types';
import type {
  CustomerSegmentPage,
  OfferUsageReport,
  RepeatPurchaseReport,
} from '../types/customerAnalytics.types';

const base = 'http://localhost:8080/api/v1';
const analytics = '/admin/customers/analytics';
const profile = '72000000-0000-4000-8000-000000000001';
const program = '72000000-0000-4000-8000-000000000500';

async function login(email: string) {
  const response = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'AdminFixture123' }),
  });
  expect(response.status).toBe(200);
  const session = (await response.json()) as ApiResponse<{ tokens: { accessToken: string } }>;
  return session.data.tokens.accessToken;
}

function request(path: string, token: string) {
  return fetch(base + path, { headers: { Authorization: 'Bearer ' + token } });
}

async function read<T>(path: string, token: string) {
  const response = await request(analytics + path, token);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return ((await response.json()) as ApiResponse<T>).data;
}

function reportDay(daysAgo: number) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
  }).format(new Date(Date.now() - daysAgo * 86_400_000));
}

describe.runIf(process.env.ADMIN_CUSTOMER_ANALYTICS_FIXTURE === '1')(
  'AW #72 with dev backend and synthetic purchase evidence',
  () => {
    let staff: string;

    beforeAll(async () => {
      staff = await login('customer-ci-staff@example.test');
    });

    it('intersects all purchase filters before paging and returns reconciled evidence and profile IDs', async () => {
      const query =
        '/segments?segment=FREQUENT&size=10&minSuccessfulPurchases=3&maxSuccessfulPurchases=3' +
        '&minNetCollected=3000000&maxNetCollected=3000000' +
        '&lastPurchaseFrom=' +
        reportDay(1) +
        '&lastPurchaseTo=' +
        reportDay(0);
      const [first, second, empty] = await Promise.all([
        read<CustomerSegmentPage>(query, staff),
        read<CustomerSegmentPage>(query + '&page=1', staff),
        read<CustomerSegmentPage>(query + '&page=2', staff),
      ]);
      expect(first.customers).toMatchObject({
        page: 0,
        totalItems: 12,
        totalPages: 2,
        hasNext: true,
      });
      expect(second.customers).toMatchObject({
        page: 1,
        totalItems: 12,
        totalPages: 2,
        hasNext: false,
      });
      expect(empty.customers).toMatchObject({ page: 2, totalItems: 12, items: [] });
      expect(first.customers.items).toHaveLength(10);
      expect(second.customers.items).toHaveLength(2);
      expect(
        new Set([...first.customers.items, ...second.customers.items].map((row) => row.customerId))
          .size,
      ).toBe(12);
      const row = second.customers.items.find((customer) => customer.customerId === profile);
      expect(row).toMatchObject({
        customerId: profile,
        segment: 'FREQUENT',
        reason: 'FREQUENCY_AND_RECENCY_MET',
        labels: ['HIGH_VALUE'],
        successfulPurchasesInWindow: 3,
        netCollectedInWindow: 3_000_000,
        dataStatus: 'PENDING_RECONCILIATION',
      });
      expect(row).not.toHaveProperty('email');
      expect(row).not.toHaveProperty('phoneNumber');
      expect((await request('/admin/customers/' + profile, staff)).status).toBe(200);
    });

    it('keeps true zero, an immature cohort and offer data unavailability distinct', async () => {
      const [zero, observing, offer] = await Promise.all([
        read<RepeatPurchaseReport>('/repeat-purchases?period=QUARTER&from=2020-04-01', staff),
        read<RepeatPurchaseReport>(
          '/repeat-purchases?period=CUSTOM&from=' + reportDay(20) + '&to=' + reportDay(19),
          staff,
        ),
        read<OfferUsageReport>('/offer-usage?programId=' + program, staff),
      ]);
      expect(zero.total).toMatchObject({
        numerator: 0,
        denominator: 1,
        observing: 0,
        ratePercent: 0,
      });
      expect(zero.cohorts[0]).toMatchObject({ month: '2020-05', result: { ratePercent: 0 } });
      expect(observing.total).toMatchObject({
        numerator: 0,
        denominator: 0,
        observing: 1,
        ratePercent: null,
      });
      expect(offer).toMatchObject({
        programId: program,
        dataStatus: 'DATA_UNAVAILABLE',
        numerator: null,
        denominator: null,
        ratePercent: null,
      });
    });

    it('rejects both customer and STAFF with an effective customer.read denial', async () => {
      const tokens = await Promise.all([
        login('analytics-15@example.test'),
        login('analytics-1@example.test'),
      ]);
      for (const token of tokens) {
        const paths = [
          '/segments',
          '/repeat-purchases?period=MONTH&from=2020-05-01',
          '/offer-usage?programId=' + program,
        ];
        const responses = await Promise.all(paths.map((path) => request(analytics + path, token)));
        expect(responses.map(({ status }) => status)).toEqual([403, 403, 403]);
      }
    });
  },
);
