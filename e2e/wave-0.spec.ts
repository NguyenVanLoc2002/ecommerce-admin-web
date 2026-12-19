import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import type axeCore from 'axe-core';
import { fixtureApi } from './wave-0-fixtures';

const require = createRequire(import.meta.url);

async function noPageOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement;
    return Math.max(0, root.scrollWidth - root.clientWidth);
  })).toBe(0);
}

for (const [width, height] of [[1440, 900], [1366, 768], [1280, 800], [1024, 768], [768, 900], [390, 844]]) {
  test(`shell, table overlay and dialog fit ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const { requests } = await fixtureApi(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    await expect(page.getByText('LC-1001', { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.fonts.check('600 14px "Be Vietnam Pro"', 'Tổng quan'))).toBe(true);
    await noPageOverflow(page);
    await page.screenshot({ path: info.outputPath('shell.png'), animations: 'disabled' });

    const mobile = page.getByRole('button', { name: 'Điều hướng', exact: true });
    if (width <= 900) {
      await expect(mobile).toBeVisible();
      await mobile.press('Enter');
      await expect(page.getByRole('dialog', { name: 'LOCEN STUDIO' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(mobile).toBeFocused();
    } else {
      const collapse = page.getByRole('button', { name: 'Thu gọn' });
      await collapse.click();
      await page.getByRole('button', { name: 'Mở rộng' }).click();
      await expect(collapse).toBeFocused();
    }

    const account = page.getByRole('button', { name: 'Tài khoản Minh Anh' });
    await account.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Đăng xuất' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(account).toBeFocused();
    expect(requests.filter((request) => request.endsWith('/reservation-warehouses'))).toHaveLength(1);

    await page.goto('/brands');
    await expect(page.getByRole('heading', { name: 'Thương hiệu', exact: true })).toBeVisible();
    const row = page.getByRole('row', { name: /LOCEN Studio/ });
    const trigger = row.getByRole('button', { name: 'Thao tác' });
    await trigger.scrollIntoViewIfNeeded();
    const before = await row.boundingBox();
    await trigger.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true })).toBeFocused();
    expect((await row.boundingBox())?.height).toBe(before?.height);
    const box = await page.getByRole('menu', { name: 'Thao tác' }).boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? width)).toBeLessThanOrEqual(width);
    await noPageOverflow(page);
    await page.screenshot({ path: info.outputPath('row-menu.png'), animations: 'disabled' });
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Xóa', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();

    await trigger.press('Enter');
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Chỉnh sửa thương hiệu' });
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole('button', { name: 'Đóng', exact: true });
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Lưu thay đổi' })).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Lưu thay đổi' })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('dialog.png'), animations: 'disabled' });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test('login preserves the deep URL, restores the session and signs out', async ({ page }) => {
  const { requests } = await fixtureApi(page, 'SUPER_ADMIN', false);
  await page.goto('/brands?page=2');
  await expect(page).toHaveURL(/\/login\?redirect=%2Fbrands%3Fpage%3D2/);
  await page.getByLabel('Email address').fill('review@example.test');
  await page.locator('input[name="password"]').fill('Synthetic-password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/brands\?page=2/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Thương hiệu', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tài khoản Minh Anh' }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole('heading', { name: 'Thương hiệu', exact: true })).toHaveCount(0);
  expect(requests.filter((request) => request === 'POST /auth/logout')).toHaveLength(1);
});

test('a failed login shows a localized form error that disappears after a successful retry', async ({ page }) => {
  await fixtureApi(page, 'SUPER_ADMIN', false);
  await page.route('**/api/v1/auth/login', (route) => route.fulfill({
    status: 503,
    json: {
      success: false,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service unavailable',
      path: '/api/v1/auth/login',
      timestamp: '2026-12-19T13:00:00Z',
    },
  }), { times: 1 });

  await page.goto('/brands');
  await page.getByLabel('Email address').fill('review@example.test');
  await page.locator('input[name="password"]').fill('Synthetic-password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const loginError = page.getByText('Không thể đăng nhập. Vui lòng thử lại.', { exact: true });
  await expect(loginError).toBeVisible();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Thương hiệu', exact: true })).toBeVisible();
  await expect(loginError).toHaveCount(0);
  await expect(page.getByText('Service unavailable', { exact: true })).toHaveCount(0);
});

test('STAFF hides admin and unauthorized reservation links, route guard returns 403', async ({ page }) => {
  await fixtureApi(page, 'STAFF');
  await page.goto('/brands');
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await expect(navigation.getByRole('button', { name: 'Tiếp thị' })).toHaveCount(0);
  await expect(navigation.getByRole('link', { name: 'Giữ tồn' })).toHaveCount(0);
  await page.goto('/tax-configuration');
  await expect(page).toHaveURL(/\/403$/);
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible();
});

test('401 with expired refresh session redirects with the current route and search', async ({ page }) => {
  const api = await fixtureApi(page);
  await page.goto('/brands');
  await expect(page.getByRole('heading', { name: 'Thương hiệu', exact: true })).toBeVisible();
  api.expire();
  await page.getByRole('link', { name: 'Đơn hàng', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?redirect=%2Forders/);
  expect(api.requests.filter((request) => request === 'POST /auth/refresh-token')).toHaveLength(2);
});

test('new category action bar follows the form and invalid submit focuses the field', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await fixtureApi(page);
  await page.goto('/categories/new');
  const submit = page.getByRole('button', { name: 'Tạo danh mục' });
  const name = page.getByRole('textbox', { name: /^Tên/ }).first();
  await expect(name).toBeVisible();
  expect(await submit.evaluate((element) => {
    for (let current = element.parentElement; current; current = current.parentElement) {
      if (['fixed', 'sticky'].includes(getComputedStyle(current).position)) return false;
    }
    return true;
  })).toBe(true);
  await noPageOverflow(page);
  await submit.click();
  await expect(name).toBeFocused();
});

test('axe checks account menu accessibility', async ({ page }) => {
  await fixtureApi(page);
  await page.goto('/brands');
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const trigger = page.getByRole('button', { name: 'Tài khoản Minh Anh' });
  await trigger.click();
  const menu = page.getByRole('menu', { name: 'Tài khoản Minh Anh' });
  await expect(menu).toBeVisible();
  const violations = await menu.evaluate(async (element) => {
    const axe = (window as unknown as { axe: typeof axeCore }).axe;
    return (await axe.run(element, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })).violations;
  });
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
});

test('shipping provider filters wrap inside the viewport at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixtureApi(page);
  await page.goto('/integrations/shipping-providers');
  await expect(page.getByRole('heading', { name: 'Shipping Provider Integrations', level: 1, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No shipping provider integrations found.' })).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await noPageOverflow(page);
});

test('Catalog lists respect the Staff session write decision', async ({ page }) => {
  await fixtureApi(page, 'STAFF', true, false, true);
  await page.goto('/brands');
  await expect(page.getByRole('heading', { name: 'Thương hiệu', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Bạn chỉ có quyền xem.');
  await expect(page.getByRole('row', { name: /LOCEN Studio/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo thương hiệu' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thao tác' })).toHaveCount(0);
  await page.goto('/categories/new');
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible();
  await expect(page.locator('button[form="category-form"]')).toHaveCount(0);
});

test('product bulk controls stay inside a 360px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await fixtureApi(page);
  await page.goto('/products');
  const selected = page.getByRole('row', { name: /Áo khoác An/ });
  await expect(selected).toBeVisible();
  await selected.getByRole('checkbox').focus();
  await page.keyboard.press('Space');
  const publish = page.getByRole('button', { name: 'Xuất bản', exact: true });
  await expect(publish).toBeVisible();
  await noPageOverflow(page);
  await publish.click();
  await expect(page.getByRole('dialog', { name: 'Xuất bản 1 sản phẩm?' })).toBeVisible();
  await noPageOverflow(page);
});
