import { describe, expect, it } from 'vitest';
import { GLOBAL_SCOPE, type StaffPermissions } from '@/features/users/types/staffPermission.types';
import { marketingGrant, marketingWrite } from './useMarketingPermission';

function permissions(roles: string[], codes: string[], active = true): StaffPermissions {
  return {
    userId: 'fixture', active, roles, scope: GLOBAL_SCOPE, version: '1',
    permissions: codes.map((code) => ({
      code, allowed: true, source: 'ROLE', inheritedFrom: roles, override: null, reviewRequired: false,
    })),
  };
}

describe('marketing permission policy', () => {
  it('does not require promotion.read to access voucher history', () => {
    const data = permissions(['STAFF'], ['voucher.read']);
    expect(marketingGrant(data, 'voucher.read')).toBe(true);
    expect(marketingGrant(data, 'promotion.read')).toBe(false);
  });

  it('keeps mutation roles restricted even with a STAFF grant', () => {
    const data = permissions(['STAFF'], ['voucher.read', 'voucher.write']);
    expect(marketingWrite(data, 'voucher', 'STAFF')).toBe(false);
    expect(marketingWrite(data, 'voucher', 'ADMIN')).toBe(false);
  });

  it('requires a matching effective read and write grant, not only an admin role', () => {
    const data = permissions(['ADMIN'], ['voucher.write', 'promotion.read', 'promotion.write']);
    expect(marketingWrite(data, 'voucher', 'ADMIN')).toBe(false);
    expect(marketingWrite(data, 'promotion', 'ADMIN')).toBe(true);
  });

  it('fails closed when inactive, denied or not resolved', () => {
    expect(marketingGrant(undefined, 'voucher.read')).toBe(false);
    expect(marketingWrite(permissions(['SUPER_ADMIN'], ['voucher.read', 'voucher.write'], false), 'voucher', 'SUPER_ADMIN')).toBe(false);
    const data = permissions(['ADMIN'], ['voucher.read', 'voucher.write']);
    data.permissions[1] = { ...data.permissions[1], allowed: false, source: 'DENY', override: 'DENY' };
    expect(marketingWrite(data, 'voucher', 'ADMIN')).toBe(false);
  });
});
