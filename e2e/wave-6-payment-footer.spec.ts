import { chromium, expect, test, type Locator, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

const paymentPermissions = ['payment.read', 'payment.write'];
const sizes = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile 390', width: 390, height: 844 },
  { name: 'mobile 360', width: 360, height: 780 },
  { name: 'landscape', width: 844, height: 390 },
];

async function setupPaymentApi(page: Page) {
  await fixtureApi(page);
  await page.route('**/api/v1/admin/permissions/me', (route) =>
    route.fulfill({ json: { success: true, data: {
      active: true, permissions: paymentPermissions.map((code) => ({ code, allowed: true })),
    } } }),
  );
  await page.route('**/api/v1/admin/payments/integration/*', (route) => {
    if (route.request().method() !== 'GET') return route.abort();
    const provider = route.request().url().endsWith('/momo') ? 'momo' : 'paypal';
    return route.fulfill({ json: { success: true, data: {
      provider, enabled: true, managedInDatabase: true, environment: 'sandbox',
      hasPartnerCode: true, hasAccessKey: true, hasSecretKey: true,
      hasClientId: true, hasClientSecret: true, conversionRateSource: 'NONE',
    } } });
  });
}

async function expectFooterGeometry(dialog: Locator, bottom: boolean) {
  const geometry = await dialog.evaluate((panel, atBottom) => {
    const form = panel.querySelector('form')!;
    const body = form.parentElement!;
    const footer = panel.querySelector('.overlay-actions')!;
    const lastField = form.querySelectorAll('input')[form.querySelectorAll('input').length - 1]!;
    if (atBottom) body.scrollTop = body.scrollHeight;
    const bounds = footer.getBoundingClientRect();
    const withinViewport = (element: Element) => {
      const { top, left, bottom, right, height, width } = element.getBoundingClientRect();
      return top >= 0 && left >= 0 && bottom <= innerHeight + 1 && right <= innerWidth + 1 &&
        height > 0 && width > 0;
    };
    return {
      footerInViewport: withinViewport(footer),
      twoVisibleButtons: footer.querySelectorAll('button').length === 2 &&
        [...footer.querySelectorAll('button')].every(withinViewport),
      footerOutsideForm: !form.contains(footer),
      footerOutsideScrollArea: !body.contains(footer),
      contentEndsBeforeFooter: body.getBoundingClientRect().bottom <= bounds.top + 1,
      lastFieldAboveFooter: !atBottom || lastField.getBoundingClientRect().bottom <= bounds.top + 1,
      scrolledToEnd: !atBottom || Math.abs(body.scrollHeight - body.clientHeight - body.scrollTop) <= 1,
      pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
    };
  }, bottom);
  expect(geometry).toEqual({
    footerInViewport: true, twoVisibleButtons: true, footerOutsideForm: true,
    footerOutsideScrollArea: true, contentEndsBeforeFooter: true, lastFieldAboveFooter: true,
    scrolledToEnd: true, pageFits: true,
  });
}

async function checkPaymentEditors(page: Page, screenshot?: (name: string) => string) {
  await setupPaymentApi(page);
  for (const [provider, label] of [['momo', 'MoMo'], ['paypal', 'PayPal']]) {
    await page.goto('/integrations/payment-providers/' + provider);
    await expect(page.getByText('Chưa xác minh', { exact: true })).toBeVisible();
    const trigger = page.getByRole('button', { name: 'Chỉnh cấu hình' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Cấu hình ' + label });
    const cancel = dialog.getByRole('button', { name: 'Hủy' });
    const save = dialog.getByRole('button', { name: 'Lưu cấu hình ' + label });
    await expect(dialog).toBeVisible();
    await expectFooterGeometry(dialog, false);
    if (screenshot) await page.screenshot({ path: screenshot(`PAY-003-${provider}-open.png`) });
    await expectFooterGeometry(dialog, true);
    if (screenshot) await page.screenshot({ path: screenshot(`PAY-003-${provider}-scrolled.png`) });
    await expect(save).toHaveAttribute('form', (await dialog.locator('form').getAttribute('id'))!);
    await cancel.focus();
    await page.keyboard.press('Tab');
    await expect(save).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(save).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }
}

for (const { name, width, height } of sizes) {
  test(`PAY-003 keeps configuration actions visible at ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await checkPaymentEditors(page, (file) => info.outputPath(file));
  });
}

test('PAY-003 keeps configuration actions visible at native Chromium page zoom 125%', async ({ baseURL }, info) => {
  const profile = await mkdtemp(join(tmpdir(), 'wave6-payment-'));
  try {
    const context = await chromium.launchPersistentContext(profile, {
      baseURL,
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      channel: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? undefined : "chromium",
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      reducedMotion: 'reduce',
    });
    try {
      const settings = await context.newPage();
      await settings.goto('chrome://settings/appearance');
      const zoom = settings.getByRole('combobox', { name: /page zoom/i });
      await zoom.selectOption('1.25');
      await expect(zoom).toHaveValue('1.25');
      await zoom.scrollIntoViewIfNeeded();
      await settings.screenshot({ path: info.outputPath('chromium-page-zoom.png') });
      const page = await context.newPage();
      await page.goto('/');
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1152, 720]);
      await checkPaymentEditors(page, (file) => info.outputPath(file));
    } finally {
      await context.close();
    }
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
});
