import { act, type PropsWithChildren } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import type { Role } from '@/shared/types/auth.types';
import { ProductListPage } from '../pages/ProductListPage';
import type { ProductBulkStatus, ProductListItem } from '../types/product.types';
import type { ProductListRequestParams } from '../utils/productListQuery';

const { getList, updateStatus, confirm } = vi.hoisted(() => ({
  getList: vi.fn(),
  updateStatus: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('../services/productService', () => ({ productService: { getList, updateStatus } }));
vi.mock('../hooks/useCatalogOptions', () => ({
  useCategoryOptions: () => ({ data: [] }),
  useBrandOptions: () => ({ data: [] }),
}));
vi.mock('@/shared/hooks/useConfirmDialog', () => ({ useConfirmDialog: () => ({ confirm }) }));
vi.mock('@/shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: PropsWithChildren) => <>{children}</>,
}));

function CurrentSearch() {
  return <output data-search={useLocation().search} />;
}

function product(id: string): ProductListItem {
  return {
    id,
    name: id,
    slug: id,
    shortDescription: null,
    thumbnailUrl: null,
    minPrice: null,
    maxPrice: null,
    status: 'PUBLISHED',
    featured: false,
    brandName: null,
    categoryNames: [],
    variantCount: 0,
    activeVariantCount: 0,
    createdAt: '2026-12-02T01:00:00Z',
  };
}

describe('ProductListPage bulk status', () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;
  let products: ProductListItem[];
  let failId: string | undefined;

  async function flush(action: () => void) {
    await act(() => {
      action();
      return Promise.resolve();
    });
  }

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    products = ['Alpha', 'Beta', 'Charlie', 'Delta'].map(product);
    failId = undefined;
    confirm.mockReset().mockResolvedValue(true);
    getList.mockReset().mockImplementation(({ page, size, status }: ProductListRequestParams) => {
      const matching = products.filter((item) => !status || item.status === status);
      const totalPages = Math.ceil(matching.length / size);
      return Promise.resolve({
        items: matching.slice(page * size, (page + 1) * size),
        page,
        size,
        totalPages,
        totalItems: matching.length,
        hasNext: page + 1 < totalPages,
        hasPrevious: page > 0,
      });
    });
    updateStatus.mockReset().mockImplementation((id: string, status: ProductBulkStatus) => {
      if (id === failId) {
        return Promise.reject(
          new AppError({
            success: false,
            code: 'PRODUCT_NOT_FOUND',
            message: 'Product not found',
            path: '/api/v1/admin/products/' + id,
            timestamp: '2026-12-02T01:00:00Z',
          }),
        );
      }
      products = products.map((item) => (item.id === id ? { ...item, status } : item));
      return Promise.resolve();
    });
  });

  afterEach(async () => {
    await flush(() => root.unmount());
    container.remove();
    queryClient.clear();
    useAuthStore.getState().clear();
  });

  async function render(search: string, role: Role = 'ADMIN') {
    useAuthStore.setState({ role });
    await flush(() =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/products?' + search]}>
            <CurrentSearch />
            <ProductListPage />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
  }

  function button(name: string) {
    const match = [...container.querySelectorAll('button')].find(
      (node) => (node.getAttribute('aria-label') ?? node.textContent?.trim()) === name,
    );
    if (!match) throw new Error('Missing button ' + name);
    return match;
  }

  function rowCheckbox(name: string) {
    const row = [...container.querySelectorAll('tbody tr')].find(
      (node) => node.querySelector('button')?.textContent === name,
    );
    return row?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  }

  async function waitFor(assertion: () => void) {
    await vi.waitFor(async () => {
      await act(() => Promise.resolve());
      assertion();
    });
  }

  it('keeps failed selections and filters on page two, retries only the failed ID and clamps an empty last page', async () => {
    failId = 'Delta';
    await render('page=1&size=2&status=PUBLISHED&sort=name%2Casc&brandId=brand-1');
    await waitFor(() => expect(rowCheckbox('Delta')).toBeDefined());
    await flush(() => container.querySelector<HTMLInputElement>('thead input')?.click());
    await flush(() => button('Lưu trữ').click());

    await waitFor(() => expect(container.textContent).toContain('1 thành công · 1 lỗi'));
    expect(container.textContent).toContain('Không tìm thấy sản phẩm.');
    expect(
      container.querySelector('section[aria-label="Kết quả cập nhật sản phẩm"]')?.textContent,
    ).toContain('Charlie');
    expect(rowCheckbox('Charlie')).toBeUndefined();
    expect(rowCheckbox('Delta')?.checked).toBe(true);
    expect(container.querySelector('[aria-current="page"]')?.getAttribute('aria-label')).toBe(
      'Trang 2',
    );
    expect(updateStatus.mock.calls).toEqual([
      ['Charlie', 'ARCHIVED'],
      ['Delta', 'ARCHIVED'],
    ]);

    failId = undefined;
    await flush(() => button('Thử lại Delta').click());
    await waitFor(() => expect(rowCheckbox('Alpha')).toBeDefined());
    expect(updateStatus.mock.calls).toEqual([
      ['Charlie', 'ARCHIVED'],
      ['Delta', 'ARCHIVED'],
      ['Delta', 'ARCHIVED'],
    ]);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('2 thành công · 0 lỗi');
    expect(container.querySelector('button[aria-label="Thử lại Delta"]')).toBeNull();
    const search = new URLSearchParams(container.querySelector('output')?.dataset.search);
    expect(Object.fromEntries(search)).toMatchObject({
      page: '0',
      size: '2',
      status: 'PUBLISHED',
      sort: 'name,asc',
      brandId: 'brand-1',
    });
    expect(getList.mock.lastCall?.[0]).toMatchObject({
      page: 0,
      size: 2,
      status: 'PUBLISHED',
      sort: 'name,asc',
      brandId: 'brand-1',
    });
  });

  it('keeps selected IDs from other pages when selecting a full page', async () => {
    await render('page=0&size=2');
    await waitFor(() => expect(rowCheckbox('Alpha')).toBeDefined());
    await flush(() => rowCheckbox('Alpha')?.click());
    await flush(() => button('Trang sau').click());
    await waitFor(() => expect(rowCheckbox('Charlie')).toBeDefined());
    await flush(() => container.querySelector<HTMLInputElement>('thead input')?.click());
    await flush(() => button('Xuất bản').click());
    await waitFor(() => expect(container.textContent).toContain('3 thành công · 0 lỗi'));
    expect(updateStatus.mock.calls).toEqual([
      ['Alpha', 'PUBLISHED'],
      ['Charlie', 'PUBLISHED'],
      ['Delta', 'PUBLISHED'],
    ]);
  });

  it('does not expose the bulk controls to Staff', async () => {
    await render('page=0&size=2', 'STAFF');
    await waitFor(() => expect(container.textContent).toContain('Alpha'));
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    expect(updateStatus).not.toHaveBeenCalled();
  });
});
