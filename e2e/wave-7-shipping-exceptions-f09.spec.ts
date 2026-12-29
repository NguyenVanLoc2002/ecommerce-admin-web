import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

const date = '2026-12-24T10:00:00Z';
const baseTask = {
  id: 'exc-one',
  sourceFamily: 'BOOKING_UNKNOWN',
  sourceId: 'booking-one',
  occurrenceId: 'occurrence-one',
  orderId: 'order-one',
  orderCode: 'ORD-F09-001',
  shipmentId: 'shipment-one',
  shipmentCode: 'SHIP-F09-001',
  carrier: 'GHN',
  sourceState: 'UNKNOWN',
  sourceResolved: false,
  scopeStatus: 'COMPLETE',
  warehouseIds: ['A', 'B'],
  warehouses: [
    { id: 'A', name: 'Kho Hà Nội' },
    { id: 'B', name: 'Kho Đà Nẵng' },
  ],
  taskState: 'OPEN',
  writeVersion: 1,
  createdAt: date,
  updatedAt: date,
  canManage: true,
  canClose: true,
  canReopen: false,
};
const pageOf = (items: unknown[], page = 0, size = 20) => ({
  items,
  page,
  size,
  totalItems: items.length,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
});
async function setup(
  page: Page,
  settings: {
    allowed?: boolean;
    readonly?: boolean;
    sourceResolved?: boolean;
    lost?: boolean;
    longIds?: boolean;
  } = {},
) {
  await fixtureApi(page, 'STAFF');
  let allowed = settings.allowed !== false;
  let task = {
    ...baseTask,
    ...(settings.longIds ? { orderCode: 'ORD-F09-' + '1234567890'.repeat(5), shipmentCode: 'SHIP-F09-' + '0123456789'.repeat(5) } : {}),
    sourceResolved: Boolean(settings.sourceResolved),
    sourceState: settings.sourceResolved ? 'SUCCEEDED' : 'UNKNOWN',
    canManage: !settings.readonly,
    canClose: !settings.readonly,
  };
  const writes: { action: string; body: Record<string, unknown> }[] = [];
  let lost = settings.lost;
  let scoped = true;
  const requests: string[] = [];
  const history: unknown[] = [];
  await page.route(
    (url) =>
      url.pathname === '/api/v1/admin/shipment-exceptions' ||
      url.pathname.startsWith('/api/v1/admin/shipment-exceptions/'),
    async (route) => {
      const url = new URL(route.request().url());
      const name = url.pathname.replace('/api/v1/admin/shipment-exceptions', '');
      requests.push(url.pathname + url.search);
      const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
      const error = (status: number, code: string) =>
        route.fulfill({
          status,
          json: { success: false, code, message: code, path: url.pathname, timestamp: date },
        });
      if (name === '/capabilities')
        return ok({
          canRead: allowed,
          canManage: allowed && !settings.readonly,
          canClose: allowed && !settings.readonly,
        });
      if (!allowed) return error(403, 'FORBIDDEN');
      if (name === '/filters/warehouses') return ok(pageOf([{ id: 'A', name: 'Kho Hà Nội' }]));
      if (name === '/filters/assignees')
        return ok(pageOf([{ id: 'staff-one', displayName: 'Nhân viên A' }]));
      if (name === '') return ok(pageOf(scoped ? [task] : []));
      if (!scoped) return error(404, 'NOT_FOUND');
      if (name === '/exc-one') return ok(task);
      if (name === '/exc-one/history') return ok(pageOf(history));
      if (name === '/exc-one/assignees')
        return ok(pageOf([{ id: 'staff-one', displayName: 'Nhân viên A' }]));
      if (route.request().method() === 'POST') {
        const action = name.split('/').at(-1)!;
        const body = route.request().postDataJSON() as Record<string, unknown>;
        const replay = writes.some((w) => w.body.idempotencyKey === body.idempotencyKey);
        writes.push({ action, body });
        if (!replay) {
          if (body.writeVersion !== task.writeVersion) return error(409, 'CONCURRENT_MODIFICATION');
          task = {
            ...task,
            writeVersion: task.writeVersion + 1,
            taskState:
              action === 'handoff'
                ? 'HANDOFF'
                : action === 'close'
                  ? 'RESOLVED'
                  : action === 'start'
                    ? 'IN_PROGRESS'
                    : action === 'reopen'
                      ? 'OPEN'
                      : task.taskState,
          };
          history.push({
            id: 'history-one',
            revision: task.writeVersion,
            actorId: 'staff-one',
            action: action.toUpperCase(),
            reason: body.reason,
            createdAt: date,
            afterState: {
              taskState: task.taskState,
              sourceState: task.sourceState,
              writeVersion: task.writeVersion,
            },
          });
        }
        if (lost) {
          lost = false;
          return route.abort('failed');
        }
        return ok({
          id: task.id,
          writeVersion: task.writeVersion,
          taskState: task.taskState,
          sourceState: task.sourceState,
        });
      }
      return error(404, 'NOT_FOUND');
    },
  );
  return {
    writes,
    requests,
    revoke: () => {
      allowed = false;
    },
    revokeScope: () => {
      scoped = false;
    },
    stale: () => {
      task = { ...task, writeVersion: task.writeVersion + 1 };
    },
  };
}
const heading = 'Chưa xác định kết quả đặt vận đơn';
async function openDetail(page: Page) {
  await page.goto('/shipping-exceptions');
  await expect(page.getByRole('heading', { name: 'Vận đơn cần xử lý' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await page.getByRole('link', { name: heading }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}
async function openUpdate(page: Page) {
  await openDetail(page);
  const trigger = page.getByRole('button', { name: 'Phân công / cập nhật' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Phân công / cập nhật' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Người phụ trách')).toContainText('Nhân viên A');
  await dialog.getByLabel('Ghi chú hoặc bằng chứng').fill('Bằng chứng thử nghiệm F09');
  return { trigger, dialog };
}
test('F09 queue uses server filters and read-only detail plus SLA frame', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await setup(page, { readonly: true });
  await page.goto('/shipping-exceptions');
  await expect(page.getByRole('link', { name: 'Vận đơn cần xử lý', exact: true })).toBeVisible();
  await page.getByLabel('Kho', { exact: true }).selectOption('A');
  await expect.poll(() => f.requests.some((r) => r.includes('warehouseId=A'))).toBe(true);
  await expect(page.getByRole('link', { name: heading })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Đường dẫn' })).toContainText(
    'Vận đơn cần xử lý',
  );
  await page.screenshot({ path: info.outputPath('EXC-101.png') });
  await page.getByRole('link', { name: heading }).click();
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Phân công / cập nhật' })).toHaveCount(0);
  await expect(page.getByText('Nguồn chưa được xác minh đã xử lý.')).toBeVisible();
  await expect(page.getByRole('navigation',{name:'Đường dẫn'})).toContainText(heading);
  await page.screenshot({ path: info.outputPath('EXC-102.png') });
  await page.getByRole('link', { name: 'Về danh sách' }).click();
  await page.getByRole('link', { name: 'Cấu hình thời hạn xử lý (SLA)' }).click();
  await expect(page.getByRole('heading', { name: 'Cấu hình thời hạn xử lý (SLA)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem trước ảnh hưởng' })).toBeDisabled();
  await expect(page.getByRole('navigation',{name:'Đường dẫn'})).toContainText('Cấu hình thời hạn xử lý (SLA)');
  await page.screenshot({ path: info.outputPath('EXC-104.png') });
  expect(f.writes).toEqual([]);
});
test('F09 desktop table fits at 1280 and keeps disabled labels, title and last action readable', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setup(page, { longIds: true });
  await page.goto('/shipping-exceptions');
  const title = page.getByRole('link', { name: heading });
  await expect(title).toBeVisible();
  await expect(page.getByText('ORD-F09-' + '1234567890'.repeat(5), { exact: false })).toBeVisible();
  await expect(page.getByText('SHIP-F09-' + '0123456789'.repeat(5), { exact: true })).toBeVisible();
  const table = page.getByRole('table');
  expect(
    await table.evaluate((node) =>
      node.parentElement!.scrollWidth <= node.parentElement!.clientWidth + 1 &&
      [...node.querySelectorAll('td')].every(cell => cell.scrollWidth <= cell.clientWidth + 1)
    ),
  ).toBe(true);
  for (const [label, status] of [['Ưu tiên', 'Chưa phân loại'], ['Hạn xử lý', 'Chưa cấu hình']]) {
    const control = page.getByRole('button', { name: `${label}: ${status}`, exact: true });
    await expect(control).toBeDisabled();
    await expect(control).toHaveText(status);
    expect(await control.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const bounds = node.getBoundingClientRect();
      return [...range.getClientRects()].every(rect =>
        rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
        rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1
      ) && node.scrollWidth <= node.clientWidth + 1;
    })).toBe(true);
  }
  const action = page.getByRole('link', { name: 'Xem chi tiết' });
  await expect(action).toBeVisible();
  // Every individual word occupies one line, including the narrow action cell.
  for (const link of [title, action]) {
    expect(await link.evaluate(node => {
      const text = node.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE) return false;
      const words = (text.textContent ?? '').matchAll(/\S+/gu);
      return getComputedStyle(node).wordBreak === 'normal' && [...words].every(word => {
        const range = document.createRange();
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        return range.getClientRects().length === 1;
      });
    })).toBe(true);
  }
  expect(
    await action.evaluate(
      (node) =>
        node.getBoundingClientRect().right <=
        node.closest('table')!.parentElement!.getBoundingClientRect().right + 1,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath('EXC-101-desktop-1280.png') });
});
test('F09 absent permission denies route/sidebar', async ({ page }) => {
  await setup(page, { allowed: false });
  await page.goto('/shipping-exceptions');
  await expect(page).toHaveURL(/\/403$/);
  await expect(page.getByRole('link', { name: 'Vận đơn cần xử lý', exact: true })).toHaveCount(0);
});
test('F09 revoked warehouse in same session removes stale detail', async ({ page }) => {
  const f = await setup(page);
  await openDetail(page);
  f.revokeScope();
  await expect(page.getByText('ORD-F09-001')).toHaveCount(0, { timeout: 22000 });
  await expect(page.getByRole('button', { name: 'Phân công / cập nhật' })).toHaveCount(0);
  expect(f.writes).toEqual([]);
});
test('F09 revoked read permission in current session removes queue and nav', async ({ page }) => {
  const f = await setup(page);
  await openDetail(page);
  f.revoke();
  await expect(page).toHaveURL(/\/403$/, { timeout: 22000 });
  await expect(page.getByRole('link', { name: 'Vận đơn cần xử lý', exact: true })).toHaveCount(0);
  await expect(page.getByText('ORD-F09-001')).toHaveCount(0);
  expect(f.writes).toEqual([]);
});
test('F09 unresolved source permits handoff, never close; retains attention', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const f = await setup(page);
  const { dialog } = await openUpdate(page);
  await expect(dialog.getByRole('option', { name: 'Đóng tác vụ' })).toHaveCount(0);
  await dialog.getByLabel('Thao tác').selectOption('handoff');
  await page.screenshot({ path: info.outputPath('EXC-103.png') });
  await dialog.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/Đã bàn giao tác vụ; không đồng nghĩa/)).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body.writeVersion).toBe(1);
  expect(f.writes[0].action).toBe('handoff');
  await page.getByRole('button', { name: 'Phân công / cập nhật' }).click();
  await expect(
    page.getByRole('dialog').getByRole('option', { name: 'Tiếp tục xử lý' }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
});
test('F09 verified source enables close; version changed before submit blocks write', async ({
  page,
}) => {
  const f = await setup(page, { sourceResolved: true });
  const { dialog } = await openUpdate(page);
  await dialog.getByLabel('Thao tác').selectOption('close');
  f.stale();
  await dialog.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Phiên bản hoặc quyền đã thay đổi');
  expect(f.writes).toEqual([]);
});
test('F09 assigns eligible account and closes verified source using saved revisions', async ({
  page,
}) => {
  const f = await setup(page, { sourceResolved: true });
  const { dialog } = await openUpdate(page);
  await dialog.getByLabel('Người phụ trách').selectOption('staff-one');
  await dialog.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(dialog).toHaveCount(0);
  expect(f.writes[0].body).toMatchObject({ assigneeId: 'staff-one', writeVersion: 1 });
  await expect(page.getByText('Đã xử lý yêu cầu.', { exact: false })).toBeVisible();
  await expect(page.getByText('2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Phân công / cập nhật' }).click();
  const next = page.getByRole('dialog');
  await next.getByLabel('Thao tác').selectOption('close');
  await next.getByLabel('Ghi chú hoặc bằng chứng').fill('Đã xác minh bằng chứng nguồn');
  await next.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(next).toHaveCount(0);
  await expect(page.getByText('Đã đóng tác vụ', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Phân công / cập nhật' })).toHaveCount(0);
  expect(f.writes).toHaveLength(2);
  expect(f.writes[1].body.writeVersion).toBe(2);
});
test('F09 lost response retries only after explicit readback using original command and key', async ({
  page,
}) => {
  const f = await setup(page, { lost: true });
  const { dialog } = await openUpdate(page);
  await dialog.getByLabel('Thao tác').selectOption('start');
  await dialog.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(dialog.getByRole('button', { name: 'Kiểm tra kết quả' })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Kiểm tra kết quả' }).click();
  await expect(dialog.getByRole('button', { name: 'Đối chiếu cùng yêu cầu' })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Đối chiếu cùng yêu cầu' }).click();
  await expect(dialog).toHaveCount(0);
  expect(f.writes).toHaveLength(2);
  expect(f.writes[0]).toEqual(f.writes[1]);
});
async function checkResponsive(page: Page, screenshot?: string) {
  await setup(page);
  const { trigger, dialog } = await openUpdate(page);
  expect(
    await dialog.evaluate((node) => {
      const footer = node.querySelector('.overlay-actions')!;
      const r = footer.getBoundingClientRect();
      return (
        r.bottom <= innerHeight + 1 &&
        r.right <= innerWidth + 1 &&
        [...footer.querySelectorAll('button')].every(
          (b) => b.getBoundingClientRect().bottom <= r.bottom + 1,
        ) &&
        document.documentElement.scrollWidth <= innerWidth + 1
      );
    }),
  ).toBe(true);
  if (screenshot) await page.screenshot({ path: screenshot });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
}
for (const viewport of [
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 780 },
  { width: 844, height: 390 },
]) {
  test(`F09 footer keyboard and page fit ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await checkResponsive(page, info.outputPath('EXC-103-responsive.png'));
  });
}
test('F09 actual native Chromium zoom 125%', async ({ baseURL }, info) => {
  const profile = await mkdtemp(join(tmpdir(), 'f09-admin-'));
  try {
    const context = await chromium.launchPersistentContext(profile, {
      baseURL,
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      channel: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? undefined : 'chromium',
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
      const page = await context.newPage();
      await page.goto('/');
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1152, 720]);
      await checkResponsive(page, info.outputPath('EXC-103-native-125.png'));
    } finally {
      await context.close();
    }
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
});
