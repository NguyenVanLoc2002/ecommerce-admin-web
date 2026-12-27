import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StockAvailabilityBadge } from '../components/InventoryStockTable';

describe('stock availability labels', () => {
  it.each([
    [40, 10, 30, 'Còn khả dụng'],
    [40, 40, 0, 'Đang giữ toàn bộ'],
    [0, 0, 0, 'Hết tồn'],
  ])('reports accessible text for on-hand %d, reserved %d, available %d', (onHand, reserved, available, label) => {
    expect(renderToStaticMarkup(<StockAvailabilityBadge stock={{ onHand, reserved, available }} />)).toContain(label);
  });
});
