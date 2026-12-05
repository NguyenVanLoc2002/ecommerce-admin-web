import { describe, expect, it } from 'vitest';
import { deriveAuthUserFromAccessToken } from '@/shared/lib/jwt';
import { getInventoryExcelActor } from '../utils/inventoryExcel';

describe('inventory Excel session identity', () => {
  it('keeps the same identity when a reload restores an access token without a user ID', () => {
    const email = 'admin-ci@example.test';
    const loggedIn = { id: 'owner-id', email, roles: ['ADMIN'] };
    const payload = btoa(JSON.stringify({ sub: email, roles: ['ADMIN'] }));
    const restored = deriveAuthUserFromAccessToken(`header.${payload}.signature`);

    expect(restored?.id).toBeUndefined();
    expect(getInventoryExcelActor(loggedIn)).toBe(email);
    expect(getInventoryExcelActor(restored)).toBe(email);
  });
});
