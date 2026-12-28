import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

const draft = { version: 8, revision: 4, title: 'Chính sách thử nghiệm F11', status: 'DRAFT',
  effectiveFrom: '2026-12-01T00:00:00Z', publishedAt: null, publishedBy: null,
  content: 'Nội dung chính sách tổng hợp', canPublishRevision: true };

async function setup(page: Page, profile: 'STAFF' | 'ADMIN' = 'STAFF', options: {
  allowed?: boolean; maker?: boolean; flagOff?: boolean;
} = {}) {
  await fixtureApi(page, profile);
  let allowed = options.allowed !== false;
  let revision = draft.revision;
  let maker = Boolean(options.maker);
  const writes: { action: string; body: unknown }[] = [];
  const capabilities = () => ({
    canRead: allowed, canEdit: profile === 'ADMIN', canPublish: profile === 'ADMIN',
    publicationEnabled: !options.flagOff,
  });
  await page.route('**/api/v1/admin/permissions/me', route => route.fulfill({ json: { success: true, data: {
    active: true, roles: [profile], permissions: [{ code: 'shipping.policy.read', allowed }, { code: 'shipping.policy.write', allowed: profile === 'ADMIN' }],
  } } }));
  await page.route(url => url.pathname === '/api/v1/admin/policies/shipping' || url.pathname.startsWith('/api/v1/admin/policies/shipping/'), route => {
    const url = new URL(route.request().url());
    const name = url.pathname.replace('/api/v1/admin/policies/shipping', '');
    if (route.request().method() !== 'GET') {
      writes.push({ action: name, body: route.request().postDataJSON() });
      return route.fulfill({ json: { success: true, data: { ...draft, status: 'PUBLISHED', revision: revision + 1, canPublishRevision: false } } });
    }
    if (!allowed) return route.fulfill({ status: 403, json: { success: false, code: 'FORBIDDEN', message: 'Forbidden', path: url.pathname, timestamp: draft.effectiveFrom } });
    if (name === '/capabilities') return route.fulfill({ json: { success: true, data: capabilities() } });
    const policy = { ...draft, revision, canPublishRevision: profile === 'ADMIN' && !maker && !options.flagOff };
    if (name === '/8') return route.fulfill({ json: { success: true, data: policy } });
    if (name === '/8/history') return route.fulfill({ json: { success: true, data: { items: [{ ...draft, actor: 'fixture-actor', changedAt: draft.effectiveFrom }], hasNext: false } } });
    return route.fulfill({ json: { success: true, data: { items: [policy], hasNext: false } } });
  });
  return { writes, revoke: () => { allowed = false; }, stale: () => { revision++; }, ownDraft: () => { maker = true; } };
}

test('F11 granted STAFF reads list/detail/history with no write controls; current-session revoke hides protected content', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto('/shipping-policy');
  await expect(page.getByRole('heading', { name: 'Chính sách vận chuyển' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Chính sách vận chuyển' })).toBeVisible();
  await page.getByRole('button', { name: draft.title }).click();
  await expect(page.getByText(draft.content, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lịch sử thay đổi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo bản nháp' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lưu bản nháp' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Công bố bản đã lưu' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lưu trữ' })).toHaveCount(0);
  fixture.revoke();
  await expect(page.getByText(draft.content, { exact: true }).first()).toHaveCount(0, { timeout: 22_000 });
  expect(fixture.writes).toEqual([]);
});

test('F11 denied STAFF remains forbidden and other shipping configuration routes remain ADMIN-only', async ({ page }) => {
  await setup(page, 'STAFF', { allowed: false });
  await page.goto('/shipping-policy');
  await expect(page).toHaveURL(/\/403$/);
  await expect(page.getByRole('link', { name: 'Chính sách vận chuyển' })).toHaveCount(0);
  for (const route of ['/delivery-rules', '/shipping-calendars', '/free-shipping', '/tax-configuration']) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/403$/);
  }
});

test('F11 maker cannot publish the saved revision; publication OFF does not hide authorized archive', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN', { maker: true });
  await page.goto('/shipping-policy');
  await page.getByRole('button', { name: draft.title }).click();
  await expect(page.getByRole('button', { name: 'Công bố bản đã lưu' })).toBeDisabled();
  await expect(page.getByText(/Người chỉnh sửa cuối không thể tự công bố/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu trữ' })).toBeEnabled();
  expect(fixture.writes).toEqual([]);
});

test('F11 flag OFF independently disables publish', async ({ page }) => {
  await setup(page, 'ADMIN', { flagOff: true });
  await page.goto('/shipping-policy');
  await page.getByRole('button', { name: draft.title }).click();
  await expect(page.getByRole('button', { name: 'Công bố bản đã lưu' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lưu trữ' })).toBeEnabled();
});

test('F11 approved revision is sent exactly once; stale before submit triggers new review', async ({ page }) => {
  const fixture = await setup(page, 'ADMIN');
  await page.goto('/shipping-policy');
  await page.getByRole('button', { name: draft.title }).click();
  const trigger = page.getByRole('button', { name: 'Công bố bản đã lưu' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận công bố chính sách' });
  fixture.stale();
  await dialog.getByRole('button', { name: 'Xác nhận công bố' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('alert').filter({ hasText: 'Chưa xác minh' })).toBeVisible();
  expect(fixture.writes).toEqual([]);
  await page.getByRole('button', { name: 'Đóng và tải dữ liệu mới' }).click();
  await page.getByRole('button', { name: draft.title }).click();
  await trigger.click();
  await expect(dialog).toContainText('Lần sửa 5');
  await dialog.getByRole('button', { name: 'Xác nhận công bố' }).click();
  await expect(dialog).toHaveCount(0);
  expect(fixture.writes).toEqual([{ action: '/8/publish', body: { revision: 5 } }]);
});

async function checkPublish(page: Page, screenshot?: string) {
  await setup(page, 'ADMIN');
  await page.goto('/shipping-policy');
  await page.getByRole('button', { name: draft.title }).click();
  const trigger = page.getByRole('button', { name: 'Công bố bản đã lưu' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận công bố chính sách' });
  await expect(dialog.getByRole('button', { name: 'Xác nhận công bố' })).toBeEnabled();
  expect(await dialog.evaluate(node => {
    const footer = node.querySelector('.overlay-actions')!;
    const bounds = footer.getBoundingClientRect();
    return bounds.bottom <= innerHeight + 1 && bounds.right <= innerWidth + 1 &&
      [...footer.querySelectorAll('button')].every(btn => btn.getBoundingClientRect().bottom <= bounds.bottom + 1) &&
      document.documentElement.scrollWidth <= innerWidth + 1;
  })).toBe(true);
  if (screenshot) await page.screenshot({ path: screenshot });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
}
for (const viewport of [{ width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 360, height: 780 }, { width: 844, height: 390 }]) {
  test(`F11 publish review keyboard and footer fit ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await checkPublish(page);
  });
}

test('F11 publish review fits native Chromium page zoom 125%', async ({ baseURL }, info) => {
  const profile = await mkdtemp(join(tmpdir(), 'wave7-f11-'));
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
      await checkPublish(page, info.outputPath('f11-publish-native-125.png'));
    } finally { await context.close(); }
  } finally { await rm(profile, { recursive: true, force: true }); }
});
