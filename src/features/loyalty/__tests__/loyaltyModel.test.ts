import { describe, expect, it } from 'vitest';
import { programSchema, rewardSchema, safeImageUrl } from '../lib/loyaltyForms';
import { allowedActions, asVietnamInput, fromVietnamInput, publicationState, redemptionLabel } from '../lib/loyaltyModel';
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

describe('Loyalty runtime contract', () => {
  it('separates publication from current effectiveness with the same half-open time window as the server', () => {
    expect(publicationState(program, Date.parse(program.startsAt) - 1)).toBe('Chưa đến kỳ');
    expect(publicationState(program, Date.parse(program.startsAt))).toBe('Đang hiệu lực');
    expect(publicationState(program, Date.parse(program.endsAt))).toBe('Đã hết hiệu lực');
    expect(publicationState({ ...program, published: false }, Date.parse(program.startsAt))).toBe('Chưa công bố');
  });

  it('keeps accepted distinct from received and exposes only valid UI commands', () => {
    expect(redemptionLabel('ACCEPTED')).toBe('Đã tiếp nhận');
    expect(allowedActions(redemption, 'ADMIN')).toEqual(['BEGIN_HANDOVER', 'FULFILL', 'CANCEL', 'SHOP_UNABLE']);
    expect(allowedActions(redemption, 'STAFF')).toEqual([]);
    expect(allowedActions({ ...redemption, status: 'FULFILLED' }, 'ADMIN')).toEqual([]);
    expect(allowedActions({ ...redemption, status: 'FULFILLED' }, 'SUPER_ADMIN')).toEqual(['EXCEPTIONAL_REFUND']);
  });

  it('keeps refund and restock independent and shows no second restock command after confirmation', () => {
    expect(allowedActions({ ...redemption, status: 'REFUNDED', restockPending: true }, 'ADMIN')).toEqual(['CONFIRM_RESTOCK']);
    expect(allowedActions({ ...redemption, status: 'REFUNDED', restockPending: false }, 'ADMIN')).toEqual([]);
    expect(allowedActions({ ...redemption, status: 'CANCELLED', restockPending: true }, 'STAFF')).toEqual([]);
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
