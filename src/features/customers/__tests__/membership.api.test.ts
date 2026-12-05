// @vitest-environment node

import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse, PaginatedResponse } from '@/shared/types/api.types';
import type { AdminCustomer } from '../types/customer.types';
import type {
  MembershipAdjustment,
  MembershipLedgerEntry,
  MembershipRedemption,
} from '../types/membership.types';

const BASE = 'http://localhost:8080/api/v1';
const id = (suffix: string) => `71000000-0000-4000-8000-000000000${suffix}`;
const profile = (customerId: string) => '/admin/customers/' + customerId;
const ledger = (customerId: string) => profile(customerId) + '/membership/ledger';
const HISTORY = id('001');
const DIAMOND = id('002');
const ADJUSTMENT = id('003');

async function login(email: string) {
  const response = await fetch(BASE + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'AdminFixture123' }),
  });
  return (await data<{ tokens: { accessToken: string } }>(response)).tokens.accessToken;
}

async function data<T>(response: Response, status = 200): Promise<T> {
  const result = (await response.json()) as ApiResponse<T>;
  expect(response.status, result.message).toBe(status);
  return result.data;
}

function read(path: string, token: string) {
  return fetch(BASE + path, { headers: { Authorization: 'Bearer ' + token } });
}

function write(path: string, token: string, body: object, key = randomUUID()) {
  return fetch(BASE + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify(body),
  });
}

describe.runIf(process.env.ADMIN_MEMBERSHIP_FIXTURE === '1')(
  'AW #71 on the isolated Membership API',
  () => {
    let requester: string;
    let approver: string;
    let admin: string;
    let support: string;
    let regularStaff: string;

    beforeAll(async () => {
      [requester, approver, admin, support, regularStaff] = await Promise.all([
        login('loyalty-ci-requester@example.test'),
        login('loyalty-ci-approver@example.test'),
        login('admin-ci@example.test'),
        login('loyalty-ci-support@example.test'),
        login('customer-ci-staff@example.test'),
      ]);
    });

    it('returns both points balances, Diamond without next tier, and an empty history', async () => {
      const customer = await data<AdminCustomer>(await read(profile(DIAMOND), support));
      expect(customer).toMatchObject({
        loyaltyPoints: 4,
        membership: {
          availablePoints: 4,
          qualifyingPoints: 3000,
          tier: 'DIAMOND',
          nextTier: null,
          pointsToNextTier: 0,
          progressPercent: 100,
        },
      });
      const empty = await data<PaginatedResponse<MembershipLedgerEntry>>(
        await read(ledger(DIAMOND), support),
      );
      expect(empty).toMatchObject({ items: [], totalItems: 0 });
      expect((await read(ledger(DIAMOND), regularStaff)).status).toBe(403);
    });

    it('reads the seeded partial refund and legacy entry, with exact filters and stable pages', async () => {
      const path = ledger(HISTORY);
      const search = async (query: string) =>
        data<PaginatedResponse<MembershipLedgerEntry>>(await read(path + '?' + query, support));
      const first = await search('size=1&page=0');
      const second = await search('size=1&page=1');
      expect(first).toMatchObject({ totalItems: 4, totalPages: 4, page: 0, hasNext: true });
      expect(second).toMatchObject({ page: 1, hasPrevious: true });
      expect(first.items[0]).toMatchObject({
        type: 'REDEMPTION_REVERSAL',
        orderId: null,
        redemptionId: id('303'),
        qualifyingDelta: 0,
        availableBefore: 400,
        availableAfter: 480,
        originalDebitId: second.items[0].id,
      });
      expect(second.items[0].occurredAt).toBe(first.items[0].occurredAt);
      expect(second.items[0].type).toBe('REDEMPTION_DEBIT');
      expect(
        await data<MembershipRedemption>(
          await read('/admin/loyalty/redemptions/' + id('303'), support),
        ),
      ).toMatchObject({ customerId: HISTORY, rewardName: 'Fixture reward', status: 'CANCELLED' });

      const refunds = await search(
        'type=REFUND_SETTLED&from=2026-01-22T17:00:00Z&to=2026-01-23T17:00:00Z',
      );
      expect(refunds.items).toMatchObject([
        {
          type: 'REFUND_SETTLED',
          orderId: id('101'),
          availableDelta: -60,
          qualifyingDelta: -60,
          availableBefore: 540,
          availableAfter: 480,
          tierBefore: 'SILVER',
          tierAfter: 'BRONZE',
        },
      ]);
      expect(
        await data<{ id: string }>(await read('/admin/orders/' + id('101'), support)),
      ).toMatchObject({ id: id('101') });
      expect((await search('type=REFUND_SETTLED&to=2026-01-22T17:00:00Z')).items).toEqual([]);
      expect((await search('type=ORDER_COMPLETED')).items).toMatchObject([
        { availableDelta: 540, availableBefore: null, availableAfter: null },
      ]);
      expect((await search('type=REDEMPTION_REVERSAL&documentRef=CI71-GIFT')).items).toHaveLength(
        1,
      );
      expect((await search('type=REDEMPTION_REVERSAL&documentRef=CI71')).items).toEqual([]);
      expect((await read(ledger(id('011')), support)).status).toBe(404);
    });

    it('requires reason and a separate approver, posts one auditable change on a race, and replays safely', async () => {
      const path = profile(ADJUSTMENT) + '/membership/adjustments';
      const request = {
        availableDelta: 25,
        qualifyingDelta: 20,
        reason: 'Verified corrections',
        documentRef: 'CI71-REQ',
      };
      expect((await read(path, support)).status).toBe(403);
      expect((await write(path, support, request)).status).toBe(403);
      expect((await write(path, requester, { ...request, reason: ' ' })).status).toBe(422);

      const proposalKey = randomUUID();
      const proposed = await data<MembershipAdjustment>(
        await write(path, requester, request, proposalKey),
        201,
      );
      expect(proposed).toMatchObject({ ...request, requestedBy: id('202'), status: 'PENDING' });
      expect(
        await data<MembershipAdjustment>(await write(path, requester, request, proposalKey), 201),
      ).toEqual(proposed);
      expect(
        (await write(path, requester, { ...request, availableDelta: 26 }, proposalKey)).status,
      ).toBe(409);
      const pendingCustomer = await data<AdminCustomer>(await read(profile(ADJUSTMENT), support));
      expect(pendingCustomer.membership).toMatchObject({
        availablePoints: 40,
        qualifyingPoints: 480,
        tier: 'BRONZE',
      });

      const approval = `${path}/${proposed.id}/approval`;
      const evidence = { reason: 'Approved correction', documentRef: 'CI71-APP' };
      expect((await write(approval, admin, evidence)).status).toBe(403);
      expect((await write(approval, requester, evidence)).status).toBe(403);
      expect((await write(approval, approver, { ...evidence, reason: ' ' })).status).toBe(422);
      const keys = [randomUUID(), randomUUID()];
      const outcomes = await Promise.all(
        keys.map((key) => write(approval, approver, evidence, key)),
      );
      expect(outcomes.map(({ status }) => status).sort()).toEqual([200, 409]);
      const winningKey = keys[outcomes.findIndex(({ status }) => status === 200)];
      expect(
        await data<MembershipAdjustment>(await write(approval, approver, evidence, winningKey)),
      ).toMatchObject({ id: proposed.id, status: 'APPROVED', approvedBy: id('203') });

      const after = await data<AdminCustomer>(await read(profile(ADJUSTMENT), support));
      expect(after.membership).toMatchObject({
        availablePoints: 65,
        qualifyingPoints: 500,
        tier: 'SILVER',
        nextTier: 'GOLD',
      });
      const requests = await data<PaginatedResponse<MembershipAdjustment>>(
        await read(path, approver),
      );
      expect(requests.items).toMatchObject([
        { ...request, id: proposed.id, status: 'APPROVED', approvedBy: id('203') },
      ]);
      const audit = await data<PaginatedResponse<MembershipLedgerEntry>>(
        await read(ledger(ADJUSTMENT), support),
      );
      expect(audit.items).toMatchObject([
        {
          type: 'MANUAL_ADJUSTMENT',
          sourceRef: proposed.id,
          actor: id('203'),
          reason: evidence.reason,
          documentRef: 'CI71-APP',
          availableBefore: 40,
          availableAfter: 65,
          qualifyingDelta: 20,
          tierBefore: 'BRONZE',
          tierAfter: 'SILVER',
        },
      ]);
      expect(audit.items[0].occurredAt).toMatch(/Z$/);
    });
  },
);
