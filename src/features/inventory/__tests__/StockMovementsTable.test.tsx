import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StockMovementsTable } from '../components/StockMovementsTable';
import type { StockMovement } from '../types/inventory.types';

const movement: StockMovement = {
  id: 'movement-1',
  warehouseId: 'warehouse-1',
  warehouseName: 'Main Warehouse',
  variantId: 'variant-1',
  sku: 'SKU-001',
  variantName: 'Blue / M',
  movementType: 'EXPORT',
  quantity: 1,
  note: null,
  referenceType: null,
  referenceId: null,
  beforeOnHand: 10,
  beforeReserved: 4,
  beforeAvailable: 6,
  afterOnHand: 9,
  afterReserved: 4,
  afterAvailable: 5,
  createdAt: '2026-12-02T12:00:00Z',
  createdBy: 'admin@example.test',
};

function renderMovement(item: StockMovement) {
  return renderToStaticMarkup(
    <StockMovementsTable
      data={{
        items: [item],
        page: 0,
        size: 20,
        totalItems: 1,
        totalPages: 1,
        hasPrevious: false,
        hasNext: false,
      }}
      filters={{ page: 0, size: 20 }}
      isLoading={false}
      isError={false}
      onRetry={vi.fn()}
      onFiltersChange={vi.fn()}
      warehouses={[]}
    />,
  );
}

describe('StockMovementsTable', () => {
  it('shows a positive EXPORT quantity as a reduction in on-hand stock', () => {
    const markup = renderMovement(movement);
    expect(markup).toContain('>-1</span>');
    expect(markup).not.toContain('Số liệu tại thời điểm lập bản ghi không khớp');
  });

  it('keeps backend balances visible and flags inconsistent historical data', () => {
    const markup = renderMovement({ ...movement, afterOnHand: 10, afterAvailable: 6 });
    expect(markup).toContain('>-1</span>');
    const cells = new DOMParser().parseFromString(markup, 'text/html').querySelectorAll('tbody td');
    expect(cells[4].textContent).toBe('10');
    expect(cells[5].textContent).toContain('-1');
    expect(cells[6].textContent).toContain('10');
    expect(markup).toContain('Số liệu tại thời điểm lập bản ghi không khớp');
  });

  it('orders saved on-hand snapshots around the movement delta and distinguishes reserved deltas', () => {
    const markup = renderMovement({
      ...movement,
      movementType: 'RESERVE',
      quantity: 2,
      beforeOnHand: 10,
      afterOnHand: 10,
      beforeReserved: 4,
      afterReserved: 6,
      beforeAvailable: 6,
      afterAvailable: 4,
    });
    const dom = new DOMParser().parseFromString(markup, 'text/html');
    const headers = [...dom.querySelectorAll('thead th')].map((cell) => cell.textContent);
    expect(headers.slice(4, 7)).toEqual(['Tồn trước', 'Chênh lệch', 'Tồn sau']);
    const cells = [...dom.querySelectorAll('tbody td')].map((cell) => cell.textContent);
    expect(cells.slice(4, 7)).toEqual(['10', 'Giữ tồn+2', '10']);
    expect(cells[7]).toContain('Khả dụng 6 → 4');
    expect(cells[0]).toContain('19:00');
  });

  it('uses a placeholder for a missing quantity instead of showing zero', () => {
    const markup = renderMovement({ ...movement, quantity: null });
    expect(markup).toContain('font-semibold">—</span>');
    expect(markup).not.toContain('Số liệu tại thời điểm lập bản ghi không khớp');
  });
});
