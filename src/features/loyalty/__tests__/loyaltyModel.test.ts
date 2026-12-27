import { describe, expect, it } from 'vitest';
import { programSchema, rewardSchema, safeImageUrl } from '../lib/loyaltyForms';
import { allowedActions, asVietnamInput, canPerformAction, fromVietnamInput, hasLoyaltyPermission, publicationState, redemptionLabel } from '../lib/loyaltyModel';
import type { Program, Redemption } from '../types/loyalty.types';

const program: Program = {
  id: 'p', name: 'Pilot', description: null, startsAt: '2026-12-01T00:00:00Z',
  endsAt: '2026-12-31T00:00:00Z', provinceCodes: ['79'], published: true, version: 2,
};
const redemption: Redemption = {
  redemptionId: 'r', rewardId: 'g', programId: 'p', customerId: 'c',
  rewardName: 'Quà lúc tiếp nhận', rewardVersion: 1, points: 80, availablePoints: 100, status: 'ACCEPTED',
  acceptedAt: '2026-12-04T02:00:00Z', targetAt: '2026-12-11T02:00:00Z',
  reviewRequired: false, events: [], restockPending: false,
};

const admin = ['READ', 'HISTORY', 'CATALOG', 'PUBLISH', 'HANDOVER', 'CANCEL', 'RESOLVE', 'ADJUST'];
const superAdmin = [...admin, 'APPROVE'];
const support = ['READ', 'HISTORY', 'CANCEL'];
const warehouse = ['READ', 'HANDOVER'];

describe('Loyalty runtime contract', () => {
  it('separates publication from current effectiveness with the same half-open time window as the server', () => {
    expect(publicationState(program, Date.parse(program.startsAt) - 1)).toBe('Chưa đến kỳ');
    expect(publicationState(program, Date.parse(program.startsAt))).toBe('Đang hiệu lực');
    expect(publicationState(program, Date.parse(program.endsAt))).toBe('Đã hết hiệu lực');
    expect(publicationState({ ...program, published: false }, Date.parse(program.startsAt))).toBe('Chưa công bố');
  });

  it('keeps accepted distinct from received and exposes only valid UI commands', () => {
    expect(redemptionLabel('ACCEPTED')).toBe('Đã tiếp nhận');
    expect(allowedActions(redemption, admin)).toEqual(['BEGIN_HANDOVER', 'FULFILL', 'CANCEL', 'SHOP_UNABLE']);
    expect(allowedActions(redemption, ['READ'])).toEqual([]);
    expect(allowedActions({ ...redemption, status: 'FULFILLED' }, admin)).toEqual([]);
    expect(allowedActions({ ...redemption, status: 'FULFILLED' }, superAdmin)).toEqual(['EXCEPTIONAL_REFUND']);
  });

  it('keeps refund and restock independent and shows no second restock command after confirmation', () => {
    expect(allowedActions({ ...redemption, status: 'REFUNDED', restockPending: true }, admin)).toEqual(['CONFIRM_RESTOCK']);
    expect(allowedActions({ ...redemption, status: 'REFUNDED', restockPending: false }, admin)).toEqual([]);
    expect(allowedActions({ ...redemption, status: 'CANCELLED', restockPending: true }, ['READ'])).toEqual([]);
  });

  it('uses only authoritative staff-group grants, also for history and restock', () => {
    expect(allowedActions(redemption, support)).toEqual(['CANCEL']);
    expect(allowedActions(redemption, warehouse)).toEqual(['BEGIN_HANDOVER', 'FULFILL']);
    expect(allowedActions({ ...redemption, status: 'REPLACEMENT_PENDING' }, warehouse)).toEqual(['FULFILL_REPLACEMENT']);
    expect(allowedActions({ ...redemption, status: 'REFUNDED', restockPending: true }, warehouse)).toEqual(['CONFIRM_RESTOCK']);
    expect(hasLoyaltyPermission(support, 'HISTORY')).toBe(true);
    expect(hasLoyaltyPermission(warehouse, 'HISTORY')).toBe(false);
    expect(canPerformAction(warehouse, 'CANCEL')).toBe(false);
    expect(canPerformAction(support, 'FULFILL')).toBe(false);
  });

  it('fails closed for missing, revoked or malformed permissions instead of inferring from roles', () => {
    for (const permissions of [undefined, null, [], 'ADMIN', { permissions: admin }, ['CANCEL'], ['HISTORY']]) {
      expect(allowedActions(redemption, permissions)).toEqual([]);
      expect(hasLoyaltyPermission(permissions, 'HISTORY')).toBe(false);
      expect(canPerformAction(permissions, 'CANCEL')).toBe(false);
    }
  });

  it('converts Vietnam datetime predictably and rejects an impossible day', () => {
    const vn = '2026-12-19T08:15';
    expect(fromVietnamInput(vn)).toBe('2026-12-19T01:15:00.000Z');
    expect(asVietnamInput('2026-12-19T01:15:00.000Z')).toBe(vn + ':00.000');
    expect(fromVietnamInput('2026-02-31T08:15')).toBeUndefined();
  });

  it('rejects invalid availability, price and publication dates without coercing payloads', () => {
    const reward = {
      programId: '2deacf21-ed4c-4b35-b6ba-a9a6360b178a', name: 'Quà', description: '', imageUrl: '',
      points: '80', availableStock: '0', customerLimit: '2',
    };
    expect(rewardSchema.safeParse(reward).success).toBe(true);
    expect(rewardSchema.safeParse({ ...reward, points: '0' }).success).toBe(false);
    expect(rewardSchema.safeParse({ ...reward, availableStock: '1.2' }).success).toBe(false);
    expect(rewardSchema.safeParse({ ...reward, availableStock: '9007199254740992' }).success).toBe(false);
    expect(programSchema.safeParse({
      name: 'Thử', description: '', provinceCodes: '79, 01', startsAt: '2026-12-12T08:00', endsAt: '2026-12-11T08:00',
    }).success).toBe(false);
  });

  it('does not render unsupported or credential-bearing image URLs', () => {
    expect(safeImageUrl('https://example.test/q.png')).toBe('https://example.test/q.png');
    expect(safeImageUrl('data:image/jpeg;base64,invalid')).toBeUndefined();
    expect(safeImageUrl('https://name:pass@example.test/q.png')).toBeUndefined();
  });
});
