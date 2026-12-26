import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

const time = '2026-12-25T10:00:00Z';
const paymentId = '550e8400-e29b-41d4-a716-446655440001';
const caseId = '550e8400-e29b-41d4-a716-446655440002';
type State =
  | 'REQUESTED'
  | 'APPROVED'
  | 'EXECUTING'
  | 'UNKNOWN'
  | 'VERIFY_PENDING'
  | 'SETTLED'
  | 'CANCELLED';
const payment = {
  id: paymentId,
  paymentCode: 'TT-10479',
  orderId: 'order-f08',
  orderCode: 'LC-10479',
  amount: 1370000,
  customer: { id: 'customer-f08', fullName: 'Khách thử nghiệm' },
  method: 'ONLINE',
  status: 'PAID',
  paidAt: time,
  transactionId: 'TX-10479',
  createdAt: time,
  updatedAt: time,
};
const sampleCase = {
  id: caseId,
  paymentId,
  paymentCode: 'TT-10479',
  orderId: 'order-f08',
  orderCode: 'LC-10479',
  refundId: 'refund-f08',
  refundCode: 'RF-F08-001',
  amount: '500000',
  currency: 'VND',
  state: 'REQUESTED' as State,
  writeVersion: '1',
  makerId: 'maker-fixture',
  checkerId: null as string | null,
  executorId: null as string | null,
  verifierId: null as string | null,
  reasonCategory: 'PREPAID_CANCELLED',
  reason: 'Hủy hợp lệ fixture',
  settlementAccount: null as string | null,
  settlementReference: null as string | null,
  settlementCurrency: null as string | null,
  settlementAmount: null as string | null,
  evidenceRef: null as string | null,
  createdAt: time,
  updatedAt: time,
};
const pageOf = (items: unknown[]) => ({
  items,
  page: 0,
  size: 20,
  totalItems: items.length,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
});
async function setup(
  page: Page,
  opts: {
    read?: boolean;
    flag?: boolean;
    mode?: 'maker' | 'checker' | 'executor' | 'verifier' | 'reader';
    state?: State;
    existing?: boolean;
    lost?: boolean;
    stale?: boolean;
    unauthorized?: boolean;
    staff?: boolean;
    paymentRead?: boolean;
  } = {},
) {
  await fixtureApi(page, opts.staff ? 'STAFF' : 'ADMIN');
  let allowed = opts.read !== false;
  let flag = opts.flag !== false;
  let item = { ...sampleCase, state: opts.state ?? 'REQUESTED' };
  if (opts.state === 'VERIFY_PENDING')
    item = {
      ...item,
      checkerId: 'checker-fixture',
      executorId: 'executor-fixture',
      settlementAccount: 'SHOP-FIXTURE',
      settlementReference: 'RF-EVIDENCE-01',
      settlementCurrency: 'VND',
      settlementAmount: '500000',
      evidenceRef: 'DOC-FIXTURE-01',
    };
  let exists = opts.existing !== false;
  let lose = opts.lost;
  let stale = opts.stale;
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const requests: string[] = [];
  const history: unknown[] = [];
  const receipts = new Map<string, typeof sampleCase>();
  const mode = opts.mode ?? 'checker';
  const actions = () => {
    if (!flag || !exists) return [];
    if (mode === 'maker') return ['REQUESTED', 'APPROVED'].includes(item.state) ? ['cancel'] : [];
    if (mode === 'checker') return item.state === 'REQUESTED' ? ['approve', 'reject'] : [];
    if (mode === 'executor')
      return item.state === 'APPROVED'
        ? ['begin']
        : item.state === 'EXECUTING'
          ? ['submit-evidence', 'mark-unknown']
          : item.state === 'UNKNOWN'
            ? ['submit-evidence']
            : [];
    if (mode === 'verifier')
      return item.state === 'VERIFY_PENDING'
        ? ['verify', 'release']
        : item.state === 'UNKNOWN'
          ? ['release']
          : [];
    return [];
  };
  const dto = () => ({ ...item, allowedActions: actions() });
  const eligibility = () => ({
    paymentId,
    paymentCode: payment.paymentCode,
    orderId: payment.orderId,
    orderCode: payment.orderCode,
    amount: '1370000',
    heldAmount: exists && !['SETTLED', 'CANCELLED'].includes(item.state) ? item.amount : '0',
    refundedAmount: exists && item.state === 'SETTLED' ? item.amount : '0',
    remainingAmount: exists && item.state !== 'CANCELLED' ? '870000' : '1370000',
    currency: 'VND',
    settlementCurrency: 'VND',
    eligible: flag,
    reason: flag ? 'READY' : 'FLAG_OFF',
    collectionEvidenceId: 'capture-fixture',
  });
  await page.route(
    (url) => url.pathname === '/api/v1/admin/permissions/me',
    (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            userId: '1',
            active: true,
            roles: ['ADMIN'],
            permissions: [
              { code: 'payment.read', allowed: opts.paymentRead !== false },
              { code: 'payment.refund.cases.read', allowed },
              { code: 'order.read', allowed: true },
            ],
          },
        },
      }),
  );
  await page.route(
    (url) => url.pathname.startsWith('/api/v1/admin/payments/' + paymentId),
    (route) => {
      const path = new URL(route.request().url()).pathname;
      const data = path.endsWith('/transactions')
        ? [
            {
              id: 'tx-fixture',
              paymentId,
              type: 'CAPTURE',
              amount: 1370000,
              status: 'SUCCESS',
              gatewayRef: 'TX-10479',
              createdAt: time,
            },
          ]
        : path.endsWith('/refunds') || path.endsWith('/webhook-logs')
          ? []
          : payment;
      return route.fulfill({ json: { success: true, data } });
    },
  );
  await page.route(
    (url) => url.pathname.startsWith('/api/v1/admin/refund-cases'),
    async (route) => {
      const req = route.request();
      const name = new URL(req.url()).pathname.replace('/api/v1/admin/refund-cases', '');
      requests.push(req.method() + ' ' + name);
      const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
      const err = (status: number, code: string) =>
        route.fulfill({
          status,
          json: { success: false, code, message: code, path: name, timestamp: time },
        });
      if (name === '/capabilities')
        return ok({
          enabled: flag,
          canRead: allowed,
          canRequest: allowed && mode === 'maker',
          canApprove: allowed && mode === 'checker',
          canExecute: allowed && mode === 'executor',
          canVerify: allowed && mode === 'verifier',
        });
      if (!allowed) return err(403, 'FORBIDDEN');
      if (req.method() === 'POST') {
        const body = req.postDataJSON() as Record<string, unknown>;
        writes.push({ path: name, body });
        if (opts.unauthorized) return err(401, 'UNAUTHORIZED');
        const key = String(body.idempotencyKey);
        if (receipts.has(key)) return ok({ ...receipts.get(key), allowedActions: [] });
        if (stale) {
          stale = false;
          item.writeVersion = String(Number(item.writeVersion) + 1);
          return err(409, 'CONCURRENT_MODIFICATION');
        }
        if (!name || name === '/') {
          if (mode !== 'maker') return err(403, 'FORBIDDEN');
          exists = true;
          item = {
            ...sampleCase,
            state: 'REQUESTED',
            amount: String(body.amount),
            makerId: '1',
            reason: String(body.reason),
          };
        } else {
          const action = name.split('/').at(-1)!;
          if (!actions().includes(action)) return err(403, 'FORBIDDEN');
          if (String(body.writeVersion) !== item.writeVersion)
            return err(409, 'CONCURRENT_MODIFICATION');
          const beforeState = item.state;
          item = {
            ...item,
            writeVersion: String(Number(item.writeVersion) + 1),
            state:
              action === 'approve'
                ? 'APPROVED'
                : action === 'begin'
                  ? 'EXECUTING'
                  : action === 'submit-evidence'
                    ? 'VERIFY_PENDING'
                    : action === 'mark-unknown'
                      ? 'UNKNOWN'
                      : action === 'verify'
                        ? 'SETTLED'
                        : 'CANCELLED',
          };
          history.push({
            revision: item.writeVersion,
            actorId: '1',
            action,
            reason: body.reason,
            beforeState,
            afterState: item.state,
            createdAt: time,
          });
        }
        receipts.set(key, { ...item });
        if (lose) {
          lose = false;
          return route.abort('failed');
        }
        return ok(dto());
      }
      if (name === '/payments/' + paymentId + '/eligibility') return ok(eligibility());
      if (name === '/' + caseId + '/history') return ok(pageOf(history));
      if (name === '/' + caseId) return exists ? ok(dto()) : err(404, 'NOT_FOUND');
      if (!name || name === '/') return ok(pageOf(exists ? [dto()] : []));
      return err(404, 'NOT_FOUND');
    },
  );
  return {
    writes,
    requests,
    revoke: () => {
      allowed = false;
    },
    turnOff: () => {
      flag = false;
    },
    stale: () => {
      item.writeVersion = String(Number(item.writeVersion) + 1);
    },
  };
}

async function openEmbedded(page: Page) {
  await page.goto('/payments/' + paymentId);
  const toggle = page.getByRole('button', { name: 'Xem hoàn ngoài đổi trả' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(
    page.getByRole('heading', { name: 'Hoàn tiền ngoài đổi trả', exact: true }),
  ).toBeVisible();
}
async function openCreate(page: Page) {
  await openEmbedded(page);
  await page.getByRole('button', { name: 'Tiếp tục tạo yêu cầu' }).click();
  const trigger = page.getByRole('button', { name: 'Mở biểu mẫu đề nghị' });
  await trigger.click();
  return { trigger, dialog: page.getByRole('dialog', { name: 'Tạo yêu cầu hoàn' }) };
}
async function fillCreate(dialog: ReturnType<Page['getByRole']>) {
  await dialog.getByLabel('Số tiền đề nghị').fill('500000');
  await dialog.getByLabel('Tình huống').selectOption('PREPAID_CANCELLED');
  await dialog
    .getByRole('textbox', { name: 'Lý do nghiệp vụ', exact: true })
    .fill('Hủy hợp lệ fixture');
}
async function openCase(page: Page) {
  await page.goto('/refund-cases/' + caseId);
  await expect(
    page.getByRole('heading', { name: 'Hoàn tiền ngoài đổi trả', exact: true }),
  ).toBeVisible();
}

test('F08 REF-100 preserved; REF-101–105 reference states and independent read-only flow', async ({
  page,
}, info) => {
  const f = await setup(page, { mode: 'reader' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/payments/' + paymentId);
  await expect(page.locator('[data-frame="REF-100"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('REF-100.png') });
  await page.getByRole('button', { name: 'Xem hoàn ngoài đổi trả' }).click();
  await expect(page.getByText('Tối đa còn hoàn (Backend)')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath('REF-101.png'), fullPage: true });
  await page.getByRole('button', { name: /RF-F08-001/ }).click();
  for (const [step, label] of [
    'Tra giao dịch',
    'Tạo yêu cầu',
    'Duyệt độc lập',
    'Thực hiện',
    'Đối soát',
  ].entries()) {
    await page
      .getByRole('button', { name: new RegExp('^' + (step + 1) + '\\. ' + label + '$') })
      .click();
    await expect(page.locator('[data-frame="REF-10' + (step + 1) + '"]')).toBeVisible();
    if (step > 0)
      await page.screenshot({
        path: info.outputPath('REF-10' + (step + 1) + '.png'),
        fullPage: true,
      });
  }
  await expect(page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền' })).toHaveCount(0);
  expect(f.writes).toHaveLength(0);
});

test('F08 create holds canonical amount, no self approve and exact manual action', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'maker', existing: false });
  const { dialog } = await openCreate(page);
  await dialog.getByLabel('Số tiền đề nghị').fill('500000');
  await dialog
    .getByRole('textbox', { name: 'Lý do nghiệp vụ', exact: true })
    .fill('Hủy hợp lệ fixture');
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(dialog.getByText('Chọn tình huống nghiệp vụ trước khi gửi yêu cầu.')).toBeVisible();
  expect(f.writes).toHaveLength(0);
  await fillCreate(dialog);
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ Backend.')).toBeVisible();
  await expect.poll(() => f.writes.length).toBe(1);
  expect(f.writes[0].body).toMatchObject({
    paymentId,
    amount: '500000',
    reasonCategory: 'PREPAID_CANCELLED',
    reason: 'Hủy hợp lệ fixture',
  });
  expect(f.writes[0].body.idempotencyKey).toBeTruthy();
  await expect(page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true })).toHaveCount(0);
});
test('F08 flag OFF preserves read and excludes writes; denied actor sees no queue', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'maker', flag: false });
  await openCase(page);
  await expect(page.getByText('Tính năng đang tắt.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hủy yêu cầu', exact: true })).toHaveCount(0);
  expect(f.writes).toHaveLength(0);
  f.revoke();
  await page.getByRole('button', { name: 'Đọc lại dữ liệu' }).click();
  await expect(page).toHaveURL(/\/403$/);
});
test('F08 revoke before confirmation and stale revision before POST fail closed', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'checker' });
  await openCase(page);
  await page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Duyệt yêu cầu' });
  await dialog.getByLabel('Lý do quyết định').fill('Kiểm tra stale');
  f.stale();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(
    page.getByText('Yêu cầu đã thay đổi hoặc không còn quyền.', { exact: false }),
  ).toBeVisible();
  expect(f.writes).toHaveLength(0);
  await page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true }).click();
  await dialog.getByLabel('Lý do quyết định').fill('Kiểm tra revoke');
  f.revoke();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page).toHaveURL(/\/403$/);
  expect(f.writes).toHaveLength(0);
});
test('F08 backend 409 requires read back, no automatic mutation retry', async ({ page }, info) => {
  const f = await setup(page, { mode: 'checker', stale: true });
  await openCase(page);
  await page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Duyệt yêu cầu' });
  await d.getByLabel('Lý do quyết định').fill('Giả lập xung đột');
  await page.screenshot({ path: info.outputPath('REF-103-checker-dialog.png') });
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(
    page.getByText('Dữ liệu đã thay đổi hoặc giao dịch trùng.', { exact: false }),
  ).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body.writeVersion).toBe('1');
});
test('F08 lost response holds opaque recovery across reload; only explicit same-key replay', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'maker', existing: false, lost: true });
  const { dialog } = await openCreate(page);
  await fillCreate(dialog);
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByText('Chưa xác định kết quả lệnh trước.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  const stored = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('locen-f08-recovery:'))
      .map((k) => localStorage.getItem(k))
      .join(''),
  );
  expect(stored).not.toContain('Hủy hợp lệ fixture');
  expect(stored).not.toContain('500000');
  await page.reload();
  await page.getByRole('button', { name: 'Xem hoàn ngoài đổi trả' }).click();
  await page.getByRole('button', { name: 'Phục hồi cùng lệnh' }).click();
  const d = page.getByRole('dialog', { name: 'Phục hồi đúng lệnh ban đầu' });
  await fillCreate(d);
  await d.getByLabel('Số tiền đề nghị').fill('510000');
  await d.getByRole('button', { name: 'Gửi lại cùng khóa' }).click();
  await expect(page.getByText('Còn lệnh chưa xác định.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  await page.getByRole('button', { name: 'Phục hồi cùng lệnh' }).click();
  await fillCreate(d);
  await d.getByRole('button', { name: 'Gửi lại cùng khóa' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ Backend.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(2);
  expect(f.writes[1].body).toEqual(f.writes[0].body);
});
test('F08 401 financial command never auto-replays after token refresh', async ({ page }) => {
  const f = await setup(page, { mode: 'checker', unauthorized: true });
  await openCase(page);
  await page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Duyệt yêu cầu' });
  await dialog.getByLabel('Lý do quyết định').fill('Kiểm tra phiên');
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect.poll(() => f.writes.length).toBe(1);
  await expect(
    page.getByText('Không còn quyền thực hiện thao tác này.', { exact: false }),
  ).toBeVisible();
  expect(f.writes).toHaveLength(1);
});
test('F08 UNKNOWN stays held, verifier action server-owned, cannot perform transfer', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'verifier', state: 'UNKNOWN' });
  await openCase(page);
  await expect(page.getByText('Kết quả chưa xác định.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '5. Đối soát' }).click();
  await expect(page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xác minh không ghi nợ và giải phóng' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xác minh không ghi nợ và giải phóng' });
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu fixture không ghi nợ');
  await dialog.getByLabel('Mã chứng từ xác minh không ghi nợ').fill('TEST-EVIDENCE');
  await dialog
    .getByRole('checkbox', { name: 'Tôi đã xác minh độc lập bằng chứng xác nhận không ghi nợ.' })
    .check();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ Backend.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].path).toBe('/' + caseId + '/release');
});
test('F08 evidence requires single-transfer attestation and source currency; no actual transfer UI', async ({
  page,
}, info) => {
  const f = await setup(page, { mode: 'executor', state: 'EXECUTING' });
  await openCase(page);
  await page.getByRole('button', { name: 'Ghi nhận chứng từ', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Ghi nhận chứng từ' });
  await d.getByLabel('Lý do quyết định').fill('Chứng từ fixture đã kiểm tra');
  await d.getByLabel('Bí danh tài khoản đối soát').fill('SHOP-FIXTURE');
  await d.getByLabel('Tham chiếu khoản hoàn thực tế duy nhất').fill('RF-FIXTURE-123');
  await expect(d.getByLabel('Tiền tệ gốc đối soát')).toHaveValue('VND');
  await expect(d.getByLabel('Tiền tệ gốc đối soát')).toHaveAttribute('readonly', '');
  await d.getByLabel('Số tiền từ chứng từ').fill('500000');
  await d.getByLabel('Tham chiếu chứng từ đã lược bỏ').fill('DOC-FIXTURE-123');
  await d.getByRole('checkbox').check();
  await page.screenshot({ path: info.outputPath('REF-104-executor-evidence-dialog.png') });
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ Backend.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body).toMatchObject({
    settlementCurrency: 'VND',
    settlementAmount: '500000',
    evidenceKind: 'SINGLE_TRANSFER',
  });
  await expect(page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền' })).toHaveCount(0);
});
test('F08 independent verifier confirms exact stored evidence rather than requesting provider', async ({
  page,
}, info) => {
  const f = await setup(page, { mode: 'verifier', state: 'VERIFY_PENDING' });
  await openCase(page);
  await expect(page.getByText('RF-EVIDENCE-01')).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Xác nhận đối soát hoàn tiền' });
  await d.getByLabel('Lý do quyết định').fill('Kiểm chứng fixture độc lập');
  await page.screenshot({ path: info.outputPath('REF-105-verifier-dialog.png') });
  await d.getByRole('checkbox').check();
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ Backend.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body).toMatchObject({ confirmedSingleTransfer: true, writeVersion: '1' });
  expect(f.writes[0].body).not.toHaveProperty('settlementReference');
});
test('F08 STAFF cannot see or request refund-case routes', async ({ page }) => {
  const f = await setup(page, { staff: true, mode: 'maker' });
  await page.goto('/refund-cases');
  await expect(page).toHaveURL(/\/403$/);
  expect(f.requests).toHaveLength(0);
});
test('F08 independent permission allows UUID lookup without payment.read', async ({ page }) => {
  const f = await setup(page, { mode: 'maker', existing: false, paymentRead: false });
  await page.goto('/refund-cases');
  await expect(
    page.getByRole('heading', { name: 'Tra cứu giao dịch theo ID thanh toán' }),
  ).toBeVisible();
  await page.getByLabel('ID thanh toán').fill(paymentId);
  await page.getByRole('button', { name: 'Tra giao dịch', exact: true }).click();
  await expect(page.getByText('Tối đa còn hoàn (Backend)')).toBeVisible();
  expect(f.requests).toContain('GET /payments/' + paymentId + '/eligibility');
  expect(f.writes).toHaveLength(0);
});
test('F08 another tab sees the unresolved recovery lock and cannot generate new request', async ({
  page,
  context,
}) => {
  const f = await setup(page, { mode: 'maker', existing: false, lost: true });
  const { dialog } = await openCreate(page);
  await fillCreate(dialog);
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(page.getByText('Chưa xác định kết quả lệnh trước.', { exact: false })).toBeVisible();
  const another = await context.newPage();
  const g = await setup(another, { mode: 'maker', existing: false });
  await openEmbedded(another);
  await expect(
    another.getByText('Chưa xác định kết quả lệnh trước.', { exact: false }),
  ).toBeVisible();
  await expect(another.getByRole('button', { name: 'Tiếp tục tạo yêu cầu' })).toBeDisabled();
  expect(f.writes).toHaveLength(1);
  expect(g.writes).toHaveLength(0);
  await another.close();
});
for (const [width, height] of [
  [360, 780],
  [844, 390],
]) {
  test('F08 long evidence form footer visible ' + width + 'x' + height, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await setup(page, { mode: 'executor', state: 'EXECUTING' });
    await openCase(page);
    const trigger = page.getByRole('button', { name: 'Ghi nhận chứng từ', exact: true });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Ghi nhận chứng từ' });
    const footer = dialog.locator('.overlay-actions');
    await expect(footer).toBeVisible();
    const initial = await footer.boundingBox();
    expect(initial!.y + initial!.height).toBeLessThanOrEqual(height + 1);
    await dialog.getByRole('checkbox').scrollIntoViewIfNeeded();
    const scrolled = await footer.boundingBox();
    expect(scrolled!.y + scrolled!.height).toBeLessThanOrEqual(height + 1);
    expect(scrolled!.y).toBeCloseTo(initial!.y, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    await page.screenshot({
      path: info.outputPath('REF-104-evidence-' + width + 'x' + height + '.png'),
    });
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });
}
async function responsive(page: Page, path: string) {
  const { trigger, dialog } = await openCreate(page);
  await expect(dialog).toBeVisible();
  const geometry = await dialog.evaluate((el) => {
    const footer = el.querySelector('.overlay-actions')!;
    const r = footer.getBoundingClientRect();
    return {
      right: r.right,
      bottom: r.bottom,
      scroll: document.documentElement.scrollWidth,
      viewport: innerWidth,
      height: innerHeight,
    };
  });
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.viewport + 1);
  expect(geometry.right).toBeLessThanOrEqual(geometry.viewport + 1);
  expect(geometry.bottom).toBeLessThanOrEqual(geometry.height + 1);
  await page.screenshot({ path });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
}
for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 780],
  [844, 390],
]) {
  test('F08 modal/page fits ' + width + 'x' + height, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await setup(page, { mode: 'maker', existing: false });
    await responsive(page, info.outputPath('REF-102-' + width + 'x' + height + '.png'));
  });
}
test('F08 native Chromium Page Zoom 125%', async ({ baseURL }, info) => {
  const profile = await mkdtemp(join(tmpdir(), 'f08-admin-'));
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
      await setup(page, { mode: 'maker', existing: false });
      await page.goto('/');
      await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1152, 720]);
      await responsive(page, info.outputPath('REF-102-native-125.png'));
    } finally {
      await context.close();
    }
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
});

// QA-only supplemental evidence capture; exact Admin application source is unchanged.
test('F08 supplemental native raster evidence', async ({ baseURL }, info) => {
  const profile = await mkdtemp(join(tmpdir(), 'f08-zoom-qa-'));
  try {
    const context = await chromium.launchPersistentContext(profile, {
      baseURL, channel: 'chromium', viewport: { width: 1440, height: 900 },
      locale: 'en-US', reducedMotion: 'reduce',
    });
    try {
      const settings = await context.newPage();
      await settings.goto('chrome://settings/appearance');
      const zoom = settings.getByRole('combobox', { name: /page zoom/i });
      await zoom.selectOption('1.25');
      await expect(zoom).toHaveValue('1.25');
      await settings.close();
      const page = await context.newPage();
      await setup(page, { mode:'maker',existing:false });
      await page.goto('/');
      await expect.poll(() => page.evaluate(() => [innerWidth,innerHeight])).toEqual([1152,720]);
      const {trigger,dialog} = await openCreate(page);
      await expect(dialog).toBeVisible();
      const captureGeometry = () => dialog.evaluate(el => {
        const footer = el.querySelector('.overlay-actions')!;
        const rect = (node:Element) => {
          const r=node.getBoundingClientRect();
          return {x:r.x,y:r.y,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
        };
        const footerRect=rect(footer);
        const button = footer.querySelector('button')!;
        const b=button.getBoundingClientRect();
        const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        return {innerWidth,innerHeight,scrollX,scrollY,devicePixelRatio,
          visualViewport:{width:visualViewport?.width,height:visualViewport?.height,scale:visualViewport?.scale,offsetTop:visualViewport?.offsetTop,pageTop:visualViewport?.pageTop},
          documentScrollWidth:document.documentElement.scrollWidth,dialog:rect(el),footer:footerRect,button:rect(button),footerButtonHit:hit === button || !!hit && button.contains(hit)};
      });
      const before = await captureGeometry();
      // Normalize the document scroll origin while keeping the same dialog and native zoom.
      await page.evaluate(() => {window.scrollTo(0,0); document.documentElement.scrollTop=0; document.body.scrollTop=0});
      await dialog.evaluate(el => {const body=el.querySelector('.overlay-body'); if(body) body.scrollTop=0});
      await page.waitForTimeout(200);
      const after=await captureGeometry();
      expect(after.footer.bottom).toBeLessThanOrEqual(after.innerHeight+1);
      expect(after.footer.top).toBeGreaterThanOrEqual(0);
      expect(after.footer.right).toBeLessThanOrEqual(after.innerWidth+1);
      expect(after.documentScrollWidth).toBeLessThanOrEqual(after.innerWidth+1);
      expect(after.footerButtonHit).toBeTruthy();
      await page.screenshot({path:info.outputPath('native-125-viewport.png'),scale:'device',animations:'disabled'});
      const cdp=await context.newCDPSession(page);
      const raster=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
      await writeFile(info.outputPath('native-125-cdp-viewport.png'),Buffer.from(raster.data,'base64'));
      await dialog.screenshot({path:info.outputPath('native-125-dialog.png'),scale:'device',animations:'disabled'});
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
      const result={appCandidate:'02bfedf01730f1e8b6468a74ce67a2f11c9b8bff',nativePageZoom:1.25,before,after,escapeCloses:true,focusRestores:true};
      console.log(JSON.stringify(result));
      await writeFile(info.outputPath('native-125-geometry.json'),JSON.stringify(result,null,2));
    } finally {await context.close();}
  } finally { await rm(profile,{recursive:true,force:true}); }
});
