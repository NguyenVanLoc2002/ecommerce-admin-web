import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

// UI fixture mirrors the approved API shape. The exact Backend wire test runs separately.
const product = {
  id: 'f10-product', name: 'Áo mẫu', slug: 'ao-mau', featured: false, status: 'PUBLISHED',
  createdAt: '2026-12-24T00:00:00Z', updatedAt: '2026-12-24T00:00:00Z', isDeleted: false,
  writeVersion: 'opaque-1', dependencyRevision: 'category-1',
  rawReturnPolicy: 'SEALED_ONLY', effectiveReturnPolicy: 'SEALED_ONLY', returnPolicySource: 'BOTH',
  returnPolicyCategoryIds: ['cat'], categories: [{ id: 'cat', name: 'Áo khoác', slug: 'ao-khoac' }],
  variantCount: 0, activeVariantCount: 0, variants: [], media: [],
};
const paged = (item: unknown) => ({ items: [item], page: 0, size: 20, totalItems: 1, totalPages: 1 });

async function setup(page: Page, opts: { allow?: boolean; legacy?: boolean; conflict?: boolean; lostResponse?: boolean } = {}) {
  await fixtureApi(page);
  let allowed = opts.allow !== false;
  let current: Record<string, unknown> = { ...product };
  if (opts.legacy) {
    delete current.writeVersion;
    delete current.dependencyRevision;
    delete current.effectiveReturnPolicy;
    delete current.returnPolicySource;
    delete current.rawReturnPolicy;
  }
  const mutations: { method: string; body: unknown }[] = [];
  const preview = {
    writeVersion: product.writeVersion, dependencyRevision: product.dependencyRevision,
    rawReturnPolicy: product.rawReturnPolicy, effectiveReturnPolicy: product.effectiveReturnPolicy,
    returnPolicySource: product.returnPolicySource, returnPolicyCategoryIds: product.returnPolicyCategoryIds,
    resetEffectiveReturnPolicy: 'SEALED_ONLY', resetReturnPolicySource: 'CATEGORY', resetReturnPolicyCategoryIds: ['cat'],
  };
  await page.route('**/api/v1/admin/permissions/me', route => route.fulfill({ json: {
    success: true, data: { active: true, permissions: [{ code: 'product.read', allowed: true }, { code: 'product.write', allowed }] },
  } }));
  await page.route('**/api/v1/admin/products?*', route => route.fulfill({ json: { success: true, data: paged(current) } }));
  await page.route('**/api/v1/admin/products/f10-product', route => {
    if (route.request().method() === 'PATCH') {
      mutations.push({ method: 'full', body: route.request().postDataJSON() });
      return route.fulfill({ status: 409, json: { success: false, code: 'CONCURRENT_MODIFICATION', message: 'Conflict', path: '/products', timestamp: product.createdAt } });
    }
    return route.fulfill({ json: { success: true, data: current } });
  });
  await page.route('**/api/v1/admin/products/f10-product/quick-edit', route => {
    mutations.push({ method: 'quick', body: route.request().postDataJSON() });
    if (opts.conflict) return route.fulfill({ status: 409, json: { success: false, code: 'CONCURRENT_MODIFICATION', message: 'Conflict', path: '/products', timestamp: product.createdAt } });
    current = { ...current, ...(route.request().postDataJSON() as Record<string, unknown>), writeVersion: 'opaque-2' };
    if (opts.lostResponse) return route.abort('failed');
    return route.fulfill({ json: { success: true, data: current } });
  });
  await page.route('**/api/v1/admin/products/f10-product/return-policy/reset-preview', route => route.fulfill({ json: { success: true, data: preview } }));
  await page.route('**/api/v1/admin/products/f10-product/return-policy/reset', route => {
    mutations.push({ method: 'reset', body: route.request().postDataJSON() });
    current = { ...current, rawReturnPolicy: null, returnPolicySource: 'CATEGORY', writeVersion: 'opaque-2' };
    return route.fulfill({ json: { success: true, data: current } });
  });
  return { mutations, deny: () => { allowed = false; } };
}

test('F10 quick edit reviews just name/featured with original version and does not retry conflict', async ({ page }) => {
  const fixture = await setup(page, { conflict: true });
  await page.goto('/products');
  const trigger = page.getByRole('button', { name: 'Thao tác', exact: true });
  await trigger.click();
  await page.getByText('Chỉnh sửa nhanh', { exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chỉnh sửa nhanh sản phẩm' });
  await dialog.getByRole('textbox', { name: 'Tên sản phẩm' }).fill('Áo mới');
  await dialog.getByRole('checkbox', { name: 'Nổi bật' }).check();
  await dialog.getByRole('button', { name: 'Xem lại' }).click();
  await expect(dialog).toContainText('Áo mẫu → Áo mới');
  await dialog.getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Sản phẩm đã thay đổi');
  await expect(dialog.getByRole('button', { name: 'Xác nhận lưu' })).toBeDisabled();
  expect(fixture.mutations).toEqual([{ method: 'quick', body: { writeVersion: 'opaque-1', name: 'Áo mới', featured: true } }]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('F10 quick edit uncertain response cannot be resent and list reads back the resulting record', async ({ page }) => {
  const fixture = await setup(page, { lostResponse: true });
  await page.goto('/products');
  await page.getByRole('button', { name: 'Thao tác', exact: true }).click();
  await page.getByText('Chỉnh sửa nhanh', { exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chỉnh sửa nhanh sản phẩm' });
  await dialog.getByRole('textbox', { name: 'Tên sản phẩm' }).fill('Tên đã lưu');
  await dialog.getByRole('button', { name: 'Xem lại' }).click();
  await dialog.getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Không xác minh được kết quả');
  await expect(dialog.getByRole('button', { name: 'Xác nhận lưu' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Tên đã lưu' })).toBeVisible();
  expect(fixture.mutations).toEqual([{ method: 'quick', body: { writeVersion: 'opaque-1', name: 'Tên đã lưu' } }]);
});

test('F10 reset renders same effective policy after clearing raw and rechecks permission', async ({ page }) => {
  const fixture = await setup(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/products/f10-product/edit');
  await expect(page.getByText('Sản phẩm và danh mục · Áo khoác')).toBeVisible();
  const trigger = page.getByRole('button', { name: 'Đặt lại theo danh mục' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Đặt lại chính sách đổi trả' });
  await expect(dialog).toContainText('Hiệu lực sau: Chỉ đổi trả khi còn nguyên niêm phong · Danh mục');
  await expect(dialog.getByRole('button', { name: 'Xác nhận đặt lại' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  fixture.deny();
  await dialog.getByRole('button', { name: 'Xác nhận đặt lại' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(fixture.mutations).toEqual([]);
});

test('F10 reset success submits both preview versions and renders inherited policy', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto('/products/f10-product/edit');
  await page.getByRole('button', { name: 'Đặt lại theo danh mục' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đặt lại chính sách đổi trả' });
  await dialog.getByRole('button', { name: 'Xác nhận đặt lại' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Không có cấu hình riêng', { exact: true })).toBeVisible();
  await expect(page.getByText('Danh mục · Áo khoác', { exact: true })).toBeVisible();
  expect(fixture.mutations).toEqual([{ method: 'reset', body: { writeVersion: 'opaque-1', dependencyRevision: 'category-1' } }]);
});

test('legacy response offers neither quick edit nor reset and still permits familiar full edit', async ({ page }) => {
  await setup(page, { legacy: true });
  await page.goto('/products');
  await page.getByRole('button', { name: 'Thao tác', exact: true }).click();
  await expect(page.getByText('Chỉnh sửa nhanh', { exact: true })).toHaveCount(0);
  await page.goto('/products/f10-product/edit');
  await expect(page.getByText('API chưa cung cấp giá trị cấu hình riêng', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đặt lại theo danh mục' })).toHaveCount(0);
});

test('F10 full edit sends original writeVersion and never resets via omitted policy', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto('/products/f10-product/edit');
  await page.getByRole('textbox', { name: 'Tên sản phẩm' }).fill('Tên mới');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect.poll(() => fixture.mutations.length).toBe(1);
  expect(fixture.mutations[0].body).toMatchObject({ writeVersion: 'opaque-1', name: 'Tên mới', categoryIds: ['cat'] });
  expect(fixture.mutations[0].body).not.toHaveProperty('returnPolicy');
});

test('F10 reset preview fits real native zoom 125% and restores keyboard focus', async ({ baseURL }, info) => {
  const profile = await mkdtemp(join(tmpdir(), 'wave7-f10-'));
  try {
    const context = await chromium.launchPersistentContext(profile, {
      baseURL, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      channel: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? undefined : 'chromium',
      viewport: { width: 1440, height: 900 }, locale: 'en-US', reducedMotion: 'reduce',
    });
    try {
      const settings = await context.newPage();
      await settings.goto('chrome://settings/appearance');
      const zoom = settings.getByRole('combobox', { name: /page zoom/i });
      await zoom.selectOption('1.25');
      await expect(zoom).toHaveValue('1.25');
      const page = await context.newPage();
      await page.goto('/');
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1152, 720]);
      await setup(page);
      await page.goto('/products/f10-product/edit');
      const trigger = page.getByRole('button', { name: 'Đặt lại theo danh mục' });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: 'Đặt lại chính sách đổi trả' });
      await expect(dialog.getByRole('button', { name: 'Xác nhận đặt lại' })).toBeEnabled();
      expect(await dialog.evaluate(node => {
        const footer = node.querySelector('.overlay-actions')!;
        const bounds = footer.getBoundingClientRect();
        return bounds.bottom <= innerHeight + 1 && bounds.right <= innerWidth + 1 &&
          [...footer.querySelectorAll('button')].every(btn => btn.getBoundingClientRect().bottom <= bounds.bottom + 1) &&
          document.documentElement.scrollWidth <= innerWidth + 1;
      })).toBe(true);
      await page.screenshot({ path: info.outputPath('f10-reset-native-125.png') });
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    } finally { await context.close(); }
  } finally { await rm(profile, { recursive: true, force: true }); }
});

for (const viewport of [{ width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 360, height: 780 }]) {
  test(`F10 reset footer usable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setup(page);
    await page.goto('/products/f10-product/edit');
    const trigger = page.getByRole('button', { name: 'Đặt lại theo danh mục' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Đặt lại chính sách đổi trả' });
    await expect(dialog.getByRole('button', { name: 'Xác nhận đặt lại' })).toBeEnabled();
    expect(await dialog.evaluate(node => {
      const footer = node.querySelector('.overlay-actions')!;
      const bounds = footer.getBoundingClientRect();
      return bounds.bottom <= innerHeight + 1 && bounds.right <= innerWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1;
    })).toBe(true);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });
}
