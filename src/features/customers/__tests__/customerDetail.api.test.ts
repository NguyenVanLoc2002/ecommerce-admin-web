// @vitest-environment node

import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiError, ApiResponse, PaginatedResponse } from '@/shared/types/api.types';
import type {
  AdminCustomer,
  CustomerAddress,
  CustomerPurchaseSummary,
} from '../types/customer.types';

const BASE = 'http://localhost:8080/api/v1';
const CUSTOMER_A = '63000000-0000-4000-8000-000000000001';
const CUSTOMER_B = '63000000-0000-4000-8000-000000000002';
const CUSTOMER_DELETED = '63000000-0000-4000-8000-000000000003';
const ORDER_NEW = '63000000-0000-4000-8000-000000000101';
const PROFILE_A = '/admin/customers/' + CUSTOMER_A;

type OrderIdentity = { id: string; customerId: string; orderCode: string };

async function login(email: string) {
  const response = await fetch(BASE + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'AdminFixture123' }),
  });
  expect(response.status).toBe(200);
  const result = (await response.json()) as ApiResponse<{ tokens: { accessToken: string } }>;
  return result.data.tokens.accessToken;
}

async function read<T>(path: string, token: string): Promise<T> {
  const response = await fetch(BASE + path, { headers: { Authorization: 'Bearer ' + token } });
  expect(response.status).toBe(200);
  const result = (await response.json()) as ApiResponse<T>;
  return result.data;
}

function patch(path: string, token: string, body: object) {
  return fetch(BASE + path, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe.runIf(process.env.ADMIN_CUSTOMER_FIXTURE === '1')(
  'AW #63 against the isolated backend',
  () => {
    let staff: string;
    let admin: string;

    beforeAll(async () => {
      [staff, admin] = await Promise.all([
        login('customer-ci-staff@example.test'),
        login('customer-ci-admin@example.test'),
      ]);
    });

    it('reads two same-name profiles and scopes each order page by the profile ID', async () => {
      const [a, b] = await Promise.all([
        read<AdminCustomer>(PROFILE_A, staff),
        read<AdminCustomer>('/admin/customers/' + CUSTOMER_B, staff),
      ]);
      expect([a.firstName, a.lastName]).toEqual([b.firstName, b.lastName]);
      expect(a.id).toBe(CUSTOMER_A);
      expect(b.id).toBe(CUSTOMER_B);
      expect(a.id).not.toBe(a.userId);
      expect(b.id).not.toBe(b.userId);

      const orders = (customerId: string, filters = '') =>
        read<PaginatedResponse<OrderIdentity>>(
          '/admin/orders?customerId=' + customerId + filters,
          staff,
        );
      const [first, second, other, wrongId] = await Promise.all([
        orders(a.id, '&page=0&size=1&sort=createdAt,desc'),
        orders(a.id, '&page=1&size=1&sort=createdAt,desc'),
        orders(b.id),
        orders(a.userId),
      ]);
      expect(first).toMatchObject({ totalItems: 2, totalPages: 2, page: 0 });
      expect(second.page).toBe(1);
      expect(first.items.map(({ customerId, orderCode }) => [customerId, orderCode])).toEqual([
        [a.id, 'CI63-ALPHA-NEW'],
      ]);
      expect(second.items.map(({ orderCode }) => orderCode)).toEqual(['CI63-ALPHA-OLD']);
      expect(other.items.map(({ customerId, orderCode }) => [customerId, orderCode])).toEqual([
        [b.id, 'CI63-BETA'],
      ]);
      expect(wrongId.items).toEqual([]);
    });

    it('intersects keyword, status and inclusive date filters and opens the matching order', async () => {
      const result = await read<PaginatedResponse<OrderIdentity>>(
        '/admin/orders?customerId=' +
          CUSTOMER_A +
          '&keyword=CI63&status=CONFIRMED&createdFrom=2026-01-20T00:00:00&createdTo=2026-01-20T23:59:59.999',
        staff,
      );
      expect(result.items.map(({ id }) => id)).toEqual([ORDER_NEW]);
      expect(await read<OrderIdentity>('/admin/orders/' + ORDER_NEW, staff)).toMatchObject({
        id: ORDER_NEW,
        orderCode: 'CI63-ALPHA-NEW',
        customerId: CUSTOMER_A,
      });
      const empty = await read<PaginatedResponse<OrderIdentity>>(
        '/admin/orders?customerId=' + CUSTOMER_A + '&keyword=CI63-BETA',
        staff,
      );
      expect(empty.items).toEqual([]);
    });

    it('returns not found for a soft-deleted profile and prevents staff writes', async () => {
      const deleted = await fetch(BASE + '/admin/customers/' + CUSTOMER_DELETED, {
        headers: { Authorization: 'Bearer ' + staff },
      });
      expect(deleted.status).toBe(404);
      const error = (await deleted.json()) as ApiError;
      expect(error.code).toBe('CUSTOMER_NOT_FOUND');

      const forbidden = await patch(PROFILE_A, staff, { phoneNumber: '0900000063' });
      expect(forbidden.status).toBe(403);
      expect((await read<AdminCustomer>(PROFILE_A, staff)).phoneNumber ?? null).toBeNull();
      const updated = await patch(PROFILE_A, admin, { phoneNumber: '0900000063' });
      expect(updated.status).toBe(200);
      expect((await read<AdminCustomer>(PROFILE_A, staff)).phoneNumber).toBe('0900000063');
    });
  },
);

describe.runIf(process.env.ADMIN_CUSTOMER_FIXTURE === '1')(
  'AW #65 Customer status against the isolated backend',
  () => {
    it('enforces 403, removes a locked account from the active filter, and restores it on unlock', async () => {
      const [staff, admin, secondAdmin] = await Promise.all([
        login('customer-ci-staff@example.test'),
        login('customer-ci-admin@example.test'),
        login('admin-ci@example.test'),
      ]);
      const profile = '/admin/customers/' + CUSTOMER_B;
      const path = profile + '/status';
      const active =
        '/admin/customers?keyword=customer-ci-b%40example.test&status=ACTIVE&page=0&size=1';
      expect((await read<PaginatedResponse<AdminCustomer>>(active, staff)).items).toMatchObject([
        { id: CUSTOMER_B, status: 'ACTIVE' },
      ]);

      const initial = await read<AdminCustomer>(profile, secondAdmin);
      expect(initial.writeVersion).toBeTruthy();

      const forbidden = await patch(path, staff, {
        status: 'LOCKED',
        writeVersion: initial.writeVersion,
      });
      expect(forbidden.status).toBe(403);
      expect(((await forbidden.json()) as ApiError).code).toBe('FORBIDDEN');
      expect((await read<AdminCustomer>(profile, staff)).status).toBe('ACTIVE');

      try {
        const locked = await patch(path, admin, {
          status: 'LOCKED',
          writeVersion: initial.writeVersion,
        });
        expect(locked.status).toBe(200);
        const result = (await locked.json()) as ApiResponse<AdminCustomer>;
        expect(result.data).toMatchObject({ id: CUSTOMER_B, status: 'LOCKED' });
        expect(result.data.writeVersion).toBeTruthy();
        expect(result.data.writeVersion).not.toBe(initial.writeVersion);
        const stale = await patch(path, secondAdmin, {
          status: 'INACTIVE',
          writeVersion: initial.writeVersion,
        });
        expect(stale.status).toBe(409);
        expect(((await stale.json()) as ApiError).code).toBe('CONCURRENT_MODIFICATION');
        expect((await read<AdminCustomer>(profile, secondAdmin)).status).toBe('LOCKED');
        expect(await read<PaginatedResponse<AdminCustomer>>(active, staff)).toMatchObject({
          items: [],
          totalItems: 0,
        });
        const restored = await patch(path, secondAdmin, {
          status: 'ACTIVE',
          writeVersion: result.data.writeVersion,
        });
        expect(restored.status).toBe(200);
        expect(await restored.json()).toMatchObject({ data: { id: CUSTOMER_B, status: 'ACTIVE' } });
      } finally {
        if ((await read<AdminCustomer>(profile, admin)).status !== 'ACTIVE') {
          const cleanup = await patch(path, admin, { status: 'ACTIVE' });
          expect(cleanup.status).toBe(200);
        }
      }
      expect((await read<PaginatedResponse<AdminCustomer>>(active, staff)).items).toMatchObject([
        { id: CUSTOMER_B, status: 'ACTIVE' },
      ]);
    });
  },
);

describe.runIf(process.env.ADMIN_CUSTOMER_FIXTURE === '1')(
  'AW #70 against the isolated backend',
  () => {
    const buyer = '70000000-0000-4000-8000-000000000001';
    const buyerPath = '/admin/customers/' + buyer;
    const partialOrder = '70000000-0000-4000-8000-000000000101';
    let staff: string;
    let admin: string;
    let customer: string;

    beforeAll(async () => {
      [staff, admin, customer] = await Promise.all([
        login('customer-ci-staff@example.test'),
        login('customer-ci-admin@example.test'),
        login('customer-ci-purchases@example.test'),
      ]);
    });

    it('keeps current addresses separate from checkout snapshots and scoped to the profile', async () => {
      const getAddresses = (id: string, token: string) =>
        read<CustomerAddress[]>(`/admin/customers/${id}/addresses`, token);
      const [addresses, otherAddresses, snapshot] = await Promise.all([
        getAddresses(buyer, staff),
        getAddresses(CUSTOMER_A, admin),
        read<{ shippingStreet: string; receiverName: string; customerId: string }>(
          '/admin/orders/' + partialOrder,
          staff,
        ),
      ]);
      expect(addresses.map(({ streetAddress, isDefault }) => [streetAddress, isDefault])).toEqual([
        ['99 Current Street', true],
        ['19 Billing Street', false],
      ]);
      expect(addresses[0]).toMatchObject({
        fullAddress: '99 Current Street, Test Ward, Test City',
        receiverName: 'Purchase Fixture',
        phoneNumber: '0900000070',
      });
      expect(otherAddresses).toEqual([]);
      expect(snapshot).toMatchObject({
        customerId: buyer,
        shippingStreet: '1 Checkout Street',
        receiverName: 'Purchase Fixture',
      });
    });

    it('reconciles seven orders independently of pagination, including cancelled, COD and refunds', async () => {
      const page = (index: number) =>
        read<PaginatedResponse<OrderIdentity & { paymentStatus: string }>>(
          `/admin/orders?customerId=${buyer}&page=${index}&size=2&sort=createdAt,desc`,
          staff,
        );
      const [first, last, summary, otherSummary] = await Promise.all([
        page(0),
        page(3),
        read<CustomerPurchaseSummary>(buyerPath + '/summary', staff),
        read<CustomerPurchaseSummary>(`/admin/customers/${CUSTOMER_A}/summary`, admin),
      ]);
      expect(first).toMatchObject({ totalItems: 7, totalPages: 4, page: 0 });
      expect(first.items.map(({ orderCode }) => orderCode)).toEqual([
        'CI70-CANCELLED-UNPAID',
        'CI70-COD-UNVERIFIED',
      ]);
      expect(last.items).toMatchObject([{ id: partialOrder, paymentStatus: 'PARTIALLY_REFUNDED' }]);

      expect(summary).toMatchObject({
        customerId: buyer,
        period: { type: 'LIFETIME' },
        currency: 'VND',
        ordersCreated: 7,
        successfulPurchases: 2,
        netCollected: 350_000,
        reconciliation: {
          status: 'PENDING',
          ordersAwaitingCodCollection: 2,
          codAwaitingCollectionAmount: 100_000,
          pendingRefundAmount: 22_000,
          cancelledUnrefundedAmount: 50_000,
          unverifiedOrderCount: 1,
        },
      });
      expect(summary.period.timeZone).toBeTruthy();
      expect(summary.period.asOf).toMatch(/(?:Z|[+-]\d{2}:\d{2})$/);
      expect(summary.lastPurchaseAt).toMatch(/^2026-02-10T12:00:00(?:Z|[+-]\d{2}:\d{2})$/);
      expect(otherSummary).toMatchObject({
        customerId: CUSTOMER_A,
        ordersCreated: 2,
        successfulPurchases: 0,
        lastPurchaseAt: null,
        netCollected: 0,
        reconciliation: { status: 'CLEAR' },
      });
    });

    it.each(['addresses', 'summary'])(
      'protects the %s endpoint and forbids HTTP storage',
      async (resource) => {
        function get(profile: string, token?: string) {
          return fetch(`${BASE}/admin/customers/${profile}/${resource}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
        }

        const [allowed, anonymous, forbidden, wrongId, deleted] = await Promise.all([
          get(buyer, staff),
          get(buyer),
          get(buyer, customer),
          get('70000000-0000-4000-8000-000000000010', staff),
          get(CUSTOMER_DELETED, staff),
        ]);
        expect(allowed.status).toBe(200);
        expect(allowed.headers.get('cache-control')).toContain('no-store');
        expect(anonymous.status).toBe(401);
        expect(forbidden.status).toBe(403);
        for (const response of [wrongId, deleted]) {
          expect(response.status).toBe(404);
          expect(await response.json()).toMatchObject({ code: 'CUSTOMER_NOT_FOUND' });
        }
      },
    );
  },
);
