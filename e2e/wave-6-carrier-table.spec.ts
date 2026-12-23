import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

async function openCarriers(page: Page) {
  await fixtureApi(page, 'SUPER_ADMIN');
  await page.route('**/api/v1/admin/carriers?*', (route) =>
    route.fulfill({ json: { success: true, data: {
      items: [
        {
          id: 'carrier-1', code: 'AHAMOVE', name: 'Ahamove (demo)', providerType: 'AHAMOVE',
          status: 'ACTIVE', configEnabled: true, baseUrl: 'https://carrier.example.test/long/path',
          hasApiKey: true, hasSecretKey: true, hasWebhookSecret: true,
          connectionStatus: 'NOT_CONFIGURED', lastHealthCheckAt: null, lastHealthCheckError: null,
        },
        {
          id: 'carrier-2', code: 'GHN', name: 'Giao Hàng Nhanh (demo)', providerType: 'GHN',
          status: 'INACTIVE', configEnabled: null, baseUrl: null,
          hasApiKey: false, hasSecretKey: false, hasWebhookSecret: false,
          connectionStatus: null, lastHealthCheckAt: null, lastHealthCheckError: null,
        },
        {
          id: 'carrier-3', code: 'GHTK', name: 'Giao Hàng Tiết Kiệm (demo)', providerType: 'GHTK',
          status: 'ACTIVE', configEnabled: false, baseUrl: null,
          hasApiKey: false, hasSecretKey: false, hasWebhookSecret: false,
          connectionStatus: 'NOT_CONFIGURED', lastHealthCheckAt: null, lastHealthCheckError: null,
        },
      ], page: 0, size: 20, totalItems: 3, totalPages: 1, hasNext: false, hasPrevious: false,
    } } }),
  );
  await page.goto('/integrations/shipping-providers');
  await expect(page.getByRole('heading', { name: 'Đối tác vận chuyển' })).toBeVisible();
  const row = page.getByRole('row', { name: /Ahamove \(demo\)/i });
  await expect(row.getByText('3 / 3 khóa đã lưu')).toBeVisible();
  await expect(row.getByText('Chưa xác minh', { exact: true })).toBeVisible();
  const unconfigured = page.getByRole('row', { name: /Giao Hàng Nhanh/ });
  await expect(unconfigured.getByText('Chưa thiết lập', { exact: true })).toBeVisible();
  await expect(unconfigured.getByText('Chưa cấu hình', { exact: true })).toBeVisible();
  const disabled = page.getByRole('row', { name: /Giao Hàng Tiết Kiệm/ });
  await expect(disabled.getByText('Đã tắt', { exact: true })).toBeVisible();
  await expect(disabled.getByText('Chưa xác minh', { exact: true })).toBeVisible();
  return row;
}

for (const width of [1363, 1280, 1024, 768, 390, 360, 844]) {
  test(`Carrier table keeps controls usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 936 });
    const row = await openCarriers(page);
    const geometry = () => row.evaluate((element) => {
      const region = element.closest('table')!.parentElement!;
      const lastCheck = element.querySelector('td:nth-last-child(2)')!.getBoundingClientRect();
      const actions = element.querySelector('td:last-child')!.getBoundingClientRect();
      return {
        pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
        tableFits: region.scrollWidth <= region.clientWidth + 1,
        lastCheckIsVisible: lastCheck.right <= actions.left + 2,
        singleLine: [...element.querySelectorAll('td span, td p')]
          .filter((node) => /^(Đang hoạt động|3 \/ 3 khóa đã lưu)$/.test(node.textContent?.trim() ?? ''))
          .every((node) => getComputedStyle(node).whiteSpace === 'nowrap'),
      };
    });
    expect(await geometry()).toMatchObject({ pageFits: true, singleLine: true });
    if (width >= 1280) expect(await geometry()).toMatchObject({ tableFits: true, lastCheckIsVisible: true });

    const height = () => row.evaluate((node) => node.getBoundingClientRect().height);
    const before = await height();
    await row.getByRole('button', { name: 'Thao tác đối tác vận chuyển' }).click();
    await expect(page.getByRole('menuitem', { name: 'Chỉnh cấu hình' })).toBeVisible();
    expect(await height()).toBe(before);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem', { name: 'Chỉnh cấu hình' })).toBeHidden();
  });
}

test('Carrier table fits the page at native Chromium zoom 125%', async ({ baseURL }) => {
  const profile = await mkdtemp(join(tmpdir(), 'wave6-carrier-'));
  try {
    const context = await chromium.launchPersistentContext(profile, {
      baseURL,
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      channel: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? undefined : 'chromium',
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
    });
    try {
      const settings = await context.newPage();
      await settings.goto('chrome://settings/appearance');
      const zoom = settings.getByRole('combobox', { name: /page zoom/i });
      await zoom.selectOption('1.25');
      await expect(zoom).toHaveValue('1.25');
      const page = await context.newPage();
      const row = await openCarriers(page);
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1152, 720]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await row.getByRole('button', { name: 'Thao tác đối tác vận chuyển' }).click();
      await expect(page.getByRole('menuitem', { name: 'Chỉnh cấu hình' })).toBeVisible();
    } finally {
      await context.close();
    }
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
});
