import { beforeEach, describe, expect, it, vi } from 'vitest';
import { productService } from '../services/productService';
import type { ProductListRequestParams } from '../utils/productListQuery';

const { getMock, postMock, patchMock, deleteMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  patchMock: vi.fn(),
  deleteMock: vi.fn(),
}));

vi.mock('@/shared/lib/axios', () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    patch: patchMock,
    delete: deleteMock,
  },
}));

describe('productService', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    patchMock.mockReset();
    deleteMock.mockReset();
  });

  it('preserves backend pagination fields and does not client-filter product results', async () => {
    const params: ProductListRequestParams = {
      page: 0,
      size: 20,
      sort: 'createdAt,desc',
      keyword: 'áo',
      featured: false,
    };

    getMock.mockResolvedValue({
      items: [
        {
          id: 'prod-1',
          name: 'Váy công sở',
          slug: 'vay-cong-so',
          shortDescription: 'Office dress',
          thumbnailUrl: null,
          minPrice: 150000,
          maxPrice: 200000,
          status: 'PUBLISHED',
          featured: false,
          brandName: 'Acme',
          categoryNames: ['Women'],
          createdAt: '2026-05-01T10:00:00Z',
        },
        {
          id: 'prod-2',
          name: 'Áo thun basic',
          slug: 'ao-thun-basic',
          shortDescription: 'T-shirt',
          thumbnailUrl: null,
          minPrice: 99000,
          maxPrice: 99000,
          status: 'DRAFT',
          featured: true,
          brandName: 'Basics',
          categoryNames: ['Tops'],
          createdAt: '2026-05-02T10:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalItems: 37,
      totalPages: 2,
      hasNext: true,
      hasPrevious: false,
    });

    const response = await productService.getList(params);

    expect(getMock).toHaveBeenCalledWith('/admin/products', { params });
    expect(response.items).toHaveLength(2);
    expect(response.items.map((item) => item.name)).toEqual([
      'Váy công sở',
      'Áo thun basic',
    ]);
    expect(response.totalItems).toBe(37);
    expect(response.totalPages).toBe(2);
    expect(response.page).toBe(0);
    expect(response.size).toBe(20);
    expect(response.hasNext).toBe(true);
    expect(response.hasPrevious).toBe(false);
  });

  it('distinguishes missing variant counts from known zero and preserves explicit backend counts', async () => {
    const params: ProductListRequestParams = { page: 0, size: 20 };
    getMock.mockResolvedValue({
      items: [
        { id: 'unknown' },
        { id: 'empty', variantCount: 0, activeVariantCount: 0 },
        { id: 'two-of-three', variantCount: 3, activeVariantCount: 2 },
      ],
    });
    const result = await productService.getList(params);
    expect(result.items.map(({ id, variantCount, activeVariantCount, hasVariantCounts }) => ({
      id, variantCount, activeVariantCount, hasVariantCounts,
    }))).toEqual([
      { id: 'unknown', variantCount: 0, activeVariantCount: 0, hasVariantCounts: false },
      { id: 'empty', variantCount: 0, activeVariantCount: 0, hasVariantCounts: true },
      { id: 'two-of-three', variantCount: 3, activeVariantCount: 2, hasVariantCounts: true },
    ]);
  });

  it('reads effective policy and excludes soft-deleted variants from detail counts', async () => {
    getMock.mockResolvedValue({
      id: 'product-1',
      returnPolicy: 'SEALED_ONLY',
      variants: [
        { id: 'variant-1', status: 'ACTIVE' },
        { id: 'variant-2', status: 'INACTIVE' },
        { id: 'variant-3', status: 'ACTIVE', isDeleted: true },
      ],
    });
    const detail = await productService.getById('product-1');
    expect(detail).toMatchObject({
      returnPolicy: 'SEALED_ONLY', variantCount: 2, activeVariantCount: 1,
    });
  });

  it('distinguishes F10 null raw policy from unavailable legacy data', async () => {
    getMock.mockResolvedValueOnce({ id: 'legacy', returnPolicy: null });
    expect((await productService.getById('legacy')).rawReturnPolicy).toBeUndefined();
    getMock.mockResolvedValueOnce({
      id: 'modern', writeVersion: 'opaque', dependencyRevision: 'cat-token',
      effectiveReturnPolicy: 'SEALED_ONLY', returnPolicySource: 'CATEGORY', returnPolicyCategoryIds: ['inactive-id'],
    });
    expect(await productService.getById('modern')).toMatchObject({
      rawReturnPolicy: null, effectiveReturnPolicy: 'SEALED_ONLY', returnPolicySource: 'CATEGORY',
      returnPolicyCategoryIds: ['inactive-id'], writeVersion: 'opaque', dependencyRevision: 'cat-token',
    });
  });

  it('calls dedicated versioned quick edit and reset endpoints and rejects malformed preview', async () => {
    getMock.mockResolvedValueOnce({ effectiveReturnPolicy: 'SEALED_ONLY' });
    await expect(productService.resetPreview('p')).rejects.toThrow('API chưa cung cấp đủ dữ liệu xem trước.');
    getMock.mockResolvedValueOnce({
      writeVersion: 'opaque', dependencyRevision: 'dep', rawReturnPolicy: 'SEALED_ONLY',
      effectiveReturnPolicy: 'SEALED_ONLY', returnPolicySource: 'BOTH', returnPolicyCategoryIds: ['cat'],
      resetEffectiveReturnPolicy: 'SEALED_ONLY', resetReturnPolicySource: 'CATEGORY', resetReturnPolicyCategoryIds: ['cat'],
    });
    const preview = await productService.resetPreview('p');
    expect(preview).toMatchObject({ resetEffectiveReturnPolicy: 'SEALED_ONLY', resetReturnPolicySource: 'CATEGORY' });
    expect(getMock).toHaveBeenLastCalledWith('/admin/products/p/return-policy/reset-preview');
    await productService.quickEdit('p', { writeVersion: 'opaque', featured: false });
    expect(patchMock).toHaveBeenLastCalledWith('/admin/products/p/quick-edit', { writeVersion: 'opaque', featured: false });
    await productService.resetPolicy('p', { writeVersion: preview.writeVersion, dependencyRevision: preview.dependencyRevision });
    expect(postMock).toHaveBeenLastCalledWith('/admin/products/p/return-policy/reset', { writeVersion: 'opaque', dependencyRevision: 'dep' });
  });

  it('calls the admin product search reindex endpoint', async () => {
    postMock.mockResolvedValue({ totalProcessed: 128 });

    const response = await productService.reindexSearch();

    expect(postMock).toHaveBeenCalledWith('/admin/products/search/reindex');
    expect(response).toEqual({ totalProcessed: 128 });
  });

  it('uses the documented product CRUD endpoints', async () => {
    const createBody = {
      name: 'Verification product',
      slug: 'verification-product',
      brandId: 'brand-1',
      categoryIds: ['category-1'],
      shortDescription: 'Created for catalog verification.',
      description: 'Created for catalog verification.',
      status: 'DRAFT' as const,
      featured: false,
    };
    const updateBody = {
      name: 'Updated verification product',
      featured: true,
    };

    await productService.create(createBody);
    await productService.update('product-1', updateBody);
    await productService.remove('product-1');

    expect(postMock).toHaveBeenCalledWith('/admin/products', createBody);
    expect(patchMock).toHaveBeenCalledWith('/admin/products/product-1', updateBody);
    expect(deleteMock).toHaveBeenCalledWith('/admin/products/product-1');
  });

  it('uses the URL-based product media endpoints', async () => {
    const body = {
      mediaUrl: 'https://cdn.example.com/shirt.jpg',
      mediaType: 'IMAGE' as const,
      sortOrder: 1,
      primary: true,
      variantId: null,
    };
    postMock.mockResolvedValue({ id: 'media-1', ...body });
    patchMock.mockResolvedValue({ id: 'media-1', ...body, sortOrder: 2 });
    deleteMock.mockResolvedValue(undefined);

    await productService.createMedia('product-1', body);
    await productService.updateMedia('product-1', 'media-1', { sortOrder: 2 });
    await productService.removeMedia('product-1', 'media-1');

    expect(postMock).toHaveBeenCalledWith('/admin/products/product-1/media', body);
    expect(patchMock).toHaveBeenCalledWith('/admin/products/product-1/media/media-1', { sortOrder: 2 });
    expect(deleteMock).toHaveBeenCalledWith('/admin/products/product-1/media/media-1');
  });
});
