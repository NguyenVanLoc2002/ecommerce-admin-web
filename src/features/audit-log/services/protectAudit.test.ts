import { describe, it, expect } from 'vitest';
import { protectAudit } from './protectAudit';
describe('AUD-001 and TAB-010', () => {
  it('redacts nested changes and preserves scope and revision', () => {
    const details = {
      before: { clientSecret: 'example-1' },
      after: [{ access_key: 'example-2' }],
      reason: 'Bearer example-3',
      version: '12',
      scope: 'GLOBAL',
    };
    const safe = protectAudit(details);
    expect(JSON.stringify(safe)).not.toContain('example-');
    expect(safe).toMatchObject({ version: '12', scope: 'GLOBAL' });
    expect(details.before.clientSecret).toBe('example-1');
  });
  it('protects serialized events, field diffs and notes', () => {
    const safe = protectAudit(
      JSON.stringify({
        changes: [{ field: 'password', value: 'example-4' }],
        reason: 'token=example-5',
        warehouseIds: ['a'],
      }),
    );
    expect(safe).not.toContain('example-');
    expect(safe).toContain('warehouseIds');
  });
});
