import { describe, expect, it } from 'vitest';
import { adjustStockSchema } from '../schemas/adjustStockSchema';
import { importStockSchema } from '../schemas/importStockSchema';

const stockPair = { warehouseId: 'warehouse', variantId: 'variant' };

describe('stock transaction forms', () => {
  it.each([
    ['ADJUST', '-2', -2],
    ['ADJUST', '2', 2],
    ['EXPORT', '2', 2],
    ['RETURN', '2', 2],
  ])('converts %s quantity %s to API quantity %d', (movementType, quantity, expected) => {
    expect(adjustStockSchema.parse({ ...stockPair, movementType, quantity }).quantity).toBe(
      expected,
    );
  });

  it.each([
    ['ADJUST', ''],
    ['ADJUST', '0'],
    ['ADJUST', '-1.5'],
    ['ADJUST', '2147483648'],
    ['ADJUST', '-2147483649'],
    ['EXPORT', '-2'],
    ['RETURN', '0'],
    ['ADJUSTMENT', '1'],
  ])('rejects %s with quantity %s', (movementType, quantity) => {
    expect(adjustStockSchema.safeParse({ ...stockPair, movementType, quantity }).success).toBe(
      false,
    );
  });

  it('allows only positive 32-bit integer quantities for a stock import', () => {
    expect(importStockSchema.parse({ ...stockPair, quantity: '4' }).quantity).toBe(4);
    for (const quantity of ['', '-4', '1.5', '2147483648']) {
      expect(importStockSchema.safeParse({ ...stockPair, quantity }).success).toBe(false);
    }
  });
});
