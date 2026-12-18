import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { CategoryEditPage } from '../pages/CategoryEditPage';

vi.mock('@/features/products/hooks/useCatalogWriteAccess', () => ({ useCatalogWriteAccess: () => ({ canWrite: true }) }));

const { useCategoryMock, useCategoriesMock } = vi.hoisted(() => ({
  useCategoryMock: vi.fn(),
  useCategoriesMock: vi.fn(() => ({ data: { items: [] as unknown[] } })),
}));

vi.mock('../hooks/useCategory', () => ({ useCategory: useCategoryMock }));
vi.mock('../hooks/useCategories', () => ({ useCategories: useCategoriesMock }));
vi.mock('../hooks/useCreateCategory', () => ({ useCreateCategory: () => ({ isPending: false, mutateAsync: vi.fn() }) }));
vi.mock('../hooks/useUpdateCategory', () => ({ useUpdateCategory: () => ({ isPending: false, mutateAsync: vi.fn() }) }));
vi.mock('@/shared/hooks/useConfirmDialog', () => ({ useConfirmDialog: () => ({ confirm: vi.fn() }) }));

function renderEditPage() {
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/categories/women/edit']}>
        <Routes>
          <Route path="/categories/:id/edit" element={<CategoryEditPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CategoryEditPage', () => {
  it('renders a dedicated edit workspace instead of a modal', () => {
    useCategoryMock.mockReturnValue({
      data: {
        id: 'women', parentId: null, name: 'Women', slug: 'women', description: null,
        imageUrl: null, status: 'ACTIVE', sortOrder: 1, createdAt: '2026-05-01T00:00:00Z', isDeleted: false,
      },
      isLoading: false, isError: false, error: null, refetch: vi.fn(),
    });

    const markup = renderEditPage();

    expect(markup).toContain('Chỉnh sửa danh mục');
    expect(markup).toContain('Thông tin danh mục');
    expect(markup).toContain('Danh mục cha');
    expect(markup).toContain('Nội dung hiển thị');
    expect(markup).toContain('Lưu thay đổi');
    expect(markup).not.toContain('role="dialog"');
  });

  it('excludes the current category and all loaded descendants from its parent options', () => {
    useCategoryMock.mockReturnValue({ data: { id: 'women', parentId: null, name: 'Women' } });
    useCategoriesMock.mockReturnValueOnce({
      data: { items: [
        { id: 'women', parentId: null, name: 'Women' },
        { id: 'coats', parentId: 'women', name: 'Coats' },
        { id: 'raincoats', parentId: 'coats', name: 'Raincoats' },
        { id: 'accessories', parentId: null, name: 'Accessories' },
      ] },
    });

    const markup = renderEditPage();
    expect(markup).toContain('value="accessories"');
    expect(markup).not.toContain('value="women"');
    expect(markup).not.toContain('value="coats"');
    expect(markup).not.toContain('value="raincoats"');
  });
});
