// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '@/shared/types/api.types';
import type { ProductDetailResponse, ProductListItemResponse, ProductResetPreview } from '../types/product.types';

const API = 'http://localhost:8080/api/v1';

function request(path: string, method = 'GET', token = '', body?: object) {
  return fetch(API + path, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

async function payload<T>(response: Response, status = 200): Promise<T> {
  const body = (await response.json()) as ApiResponse<T>;
  expect(response.status, body.message).toBe(status);
  return body.data;
}

describe.runIf(process.env.ADMIN_PRODUCT_F10_FIXTURE === '1')('F10 exact Backend wire contract in isolated Admin CI', () => {
  it('reads raw/effective/tied contributors, requires quick token, rejects stale reset and preserves explicit reset semantics', async () => {
    const login = await payload<{ tokens: { accessToken: string } }>(await request('/auth/login', 'POST', '', {
      email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD,
    }));
    const token = login.tokens.accessToken;
    const unique = crypto.randomUUID();
    const category = await payload<{ id: string; writeVersion: string }>(await request('/admin/categories', 'POST', token, {
      name: `F10 category ${unique}`, slug: `f10-category-${unique}`, returnPolicy: 'SEALED_ONLY',
    }), 201);
    const second = await payload<{ id: string; writeVersion: string }>(await request('/admin/categories', 'POST', token, {
      name: `F10 inactive category ${unique}`, slug: `f10-inactive-category-${unique}`, returnPolicy: 'SEALED_ONLY',
    }), 201);
    const inactive = await payload<{ writeVersion: string }>(await request(`/admin/categories/${second.id}`, 'PATCH', token, {
      status: 'INACTIVE', writeVersion: second.writeVersion,
    }));
    const contributorIds = [category.id, second.id].sort();
    const product = await payload<ProductDetailResponse>(await request('/admin/products', 'POST', token, {
      name: `F10 product ${unique}`, slug: `f10-product-${unique}`, categoryIds: contributorIds,
      returnPolicy: 'SEALED_ONLY', status: 'DRAFT', featured: false,
    }), 200);
    const path = `/admin/products/${product.id}`;
    expect(product.writeVersion).toBeTruthy();
    expect(product).toMatchObject({
      rawReturnPolicy: 'SEALED_ONLY', effectiveReturnPolicy: 'SEALED_ONLY', returnPolicySource: 'BOTH',
    });
    expect([...product.returnPolicyCategoryIds!].sort()).toEqual(contributorIds);
    const current = await payload<ProductDetailResponse>(await request(path, 'GET', token));
    expect(current.writeVersion).toBe(product.writeVersion);
    expect(current.returnPolicyCategoryIds).toEqual(product.returnPolicyCategoryIds);
    const list = await payload<{ items: ProductListItemResponse[] }>(await request('/admin/products?page=0&size=20&keyword=' + encodeURIComponent(product.name), 'GET', token));
    expect(list.items.find(item => item.id === product.id)).toMatchObject({ writeVersion: current.writeVersion, isDeleted: false });
    expect((await request(path + '/quick-edit', 'PATCH', token, { name: 'No token' })).status).toBe(422);
    const preview = await payload<ProductResetPreview>(await request(path + '/return-policy/reset-preview', 'GET', token));
    expect(preview).toMatchObject({
      rawReturnPolicy: 'SEALED_ONLY', effectiveReturnPolicy: 'SEALED_ONLY', resetEffectiveReturnPolicy: 'SEALED_ONLY',
      resetReturnPolicySource: 'CATEGORY', resetReturnPolicyCategoryIds: product.returnPolicyCategoryIds,
    });
    const updated = await payload<ProductDetailResponse>(await request(path + '/quick-edit', 'PATCH', token, {
      writeVersion: current.writeVersion, name: product.name + ' edited', featured: true,
    }));
    expect(updated.writeVersion).not.toBe(current.writeVersion);
    expect(updated).toMatchObject({ featured: true, name: product.name + ' edited', slug: product.slug });
    expect((await request(path + '/quick-edit', 'PATCH', token, { writeVersion: current.writeVersion, featured: false })).status).toBe(409);
    expect((await request(path + '/return-policy/reset', 'POST', token, {
      writeVersion: preview.writeVersion, dependencyRevision: preview.dependencyRevision,
    })).status).toBe(409);
    const beforeCategoryChange = await payload<ProductResetPreview>(await request(path + '/return-policy/reset-preview', 'GET', token));
    await payload(await request(`/admin/categories/${second.id}`, 'PATCH', token, {
      returnPolicy: 'REVIEW_REQUIRED', writeVersion: inactive.writeVersion,
    }));
    expect((await request(path + '/return-policy/reset', 'POST', token, {
      writeVersion: beforeCategoryChange.writeVersion, dependencyRevision: beforeCategoryChange.dependencyRevision,
    })).status).toBe(409);
    const fresh = await payload<ProductResetPreview>(await request(path + '/return-policy/reset-preview', 'GET', token));
    expect(fresh.resetEffectiveReturnPolicy).toBe('REVIEW_REQUIRED');
    expect(fresh.resetReturnPolicyCategoryIds).toEqual([second.id]);
    const reset = await payload<ProductDetailResponse>(await request(path + '/return-policy/reset', 'POST', token, {
      writeVersion: fresh.writeVersion, dependencyRevision: fresh.dependencyRevision,
    }));
    expect(reset.rawReturnPolicy ?? null).toBeNull();
    expect(reset).toMatchObject({ effectiveReturnPolicy: 'REVIEW_REQUIRED', returnPolicySource: 'CATEGORY', featured: true });
    expect(reset.writeVersion).not.toBe(updated.writeVersion);
    expect(await payload<ProductDetailResponse>(await request(path, 'GET', token))).toMatchObject({
      effectiveReturnPolicy: 'REVIEW_REQUIRED', returnPolicySource: 'CATEGORY', writeVersion: reset.writeVersion,
    });
  });
});
