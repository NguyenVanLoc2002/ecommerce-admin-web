import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WarehouseTable, type WarehouseViewFilters } from '../components/WarehouseTable';
import type { Warehouse } from '../types/inventory.types';

const warehouse: Warehouse = {
  id: 'base', code: 'KHO-A', name: 'Kho A', location: 'Hà Nội',
  pickupAddress: null, pickupShortAddress: null, pickupContactName: null,
  pickupContactPhone: null, pickupLat: null, pickupLng: null,
  status: 'ACTIVE', isDeleted: false,
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-02T00:00:00Z',
};

function render(data: Warehouse[], filters: WarehouseViewFilters, canWrite = false) {
  return renderToStaticMarkup(
    <WarehouseTable
      data={data} filters={filters} canWrite={canWrite} isLoading={false} isError={false}
      onRetry={vi.fn()} onFiltersChange={vi.fn()} onDetail={vi.fn()} onEdit={vi.fn()} onCreateNew={vi.fn()}
    />,
  );
}

describe('Wave 2 warehouse list', () => {
  it('renders search, localized creation action and status filters', () => {
    const result = render([], { page: 0, size: 20 }, true);
    expect(result).toContain('Tạo kho');
    expect(result).not.toContain('Add Warehouse');
    expect(result).toContain('Trạng thái hoạt động');
    expect(result).toContain('Phạm vi bản ghi');
    expect(result).toContain('Thao tác');
  });

  it('shows activity and deletion independently without write controls in read-only', () => {
    const result = render([{ ...warehouse, isDeleted: true }], { page: 0, size: 20 });
    expect(result).toContain('Đang hoạt động');
    expect(result).toContain('Đã xóa');
    expect(result).not.toContain('Tạo kho');
    expect(result).not.toContain('Thao tác kho Kho A');
  });

  it('searches the full returned list before slicing pages and supports descending sort', () => {
    const data = Array.from({ length: 22 }, (_, index) => ({
      ...warehouse, id: String(index + 1), name: `Kho ${index + 1}`, code: `WH-${index + 1}`,
    }));
    const result = render(data, { page: 1, size: 10, sort: 'name,desc' });
    expect(result).toContain('11–20');
    expect(result).toContain('Kho 12</button>');
    expect(result).not.toContain('Kho 22</button>');

    const resultSearch = render(data, { page: 0, size: 10, keyword: 'wh-22' });
    expect(resultSearch).toContain('Kho 22</button>');
    expect(resultSearch).not.toContain('Kho 12</button>');
    expect(resultSearch).toContain('1–1');
  });
});
