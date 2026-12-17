import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SoftDeleteState } from '@/shared/types/api.types';
import { BrandTable } from '../components/BrandTable';

vi.mock('@/constants/permissions', () => ({ usePermission: () => true }));

vi.mock('@/features/brands/components/BrandRowActions', () => ({
  BrandRowActions: () => React.createElement('div', null, 'Thao tác'),
}));

describe('BrandTable', () => {
  it('renders the contract-aligned columns without a products column', () => {
    const markup = renderToStaticMarkup(
      <BrandTable
        data={{
          items: [
            {
              id: 'brand-1',
              name: 'Alpha',
              slug: 'alpha',
              description: null,
              logoUrl: null,
              sortOrder: 1,
              status: 'ACTIVE',
              createdAt: '2026-05-01T00:00:00Z',
              isDeleted: false,
            },
            {
              id: 'brand-2',
              name: 'Beta',
              slug: 'beta',
              description: null,
              logoUrl: null,
              sortOrder: null,
              status: 'INACTIVE',
              createdAt: '2026-05-01T00:00:00Z',
              isDeleted: true,
            },
          ],
          page: 0,
          size: 20,
          totalItems: 2,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false,
        }}
        isLoading={false}
        isError={false}
        onRetry={() => {}}
        filters={{ page: 0, size: 20, sort: 'name,asc', deletedState: SoftDeleteState.ALL }}
        onFiltersChange={() => {}}
        sort={undefined}
        onSortChange={() => {}}
        onEdit={() => {}}
        onCreateNew={() => {}}
        onQuickRead={vi.fn()}
        onQuickSave={vi.fn()}
        onQuickConflictDismiss={vi.fn()}
      />,
    );

    expect(markup).toContain('Thương hiệu');
    expect(markup).toContain('Thứ tự');
    expect(markup).toContain('Đã xóa');
    expect(markup).toContain('Đang hoạt động');
    expect(markup).toContain('Quick edit Alpha');
    expect(markup).not.toContain('Quick edit Beta');
    expect(markup).not.toContain('Sản phẩm');
    expect(markup).not.toContain('Bản ghi');
  });
});
