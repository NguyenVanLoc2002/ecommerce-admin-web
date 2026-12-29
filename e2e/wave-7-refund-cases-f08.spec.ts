import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureApi } from './wave-0-fixtures';

const time = '2026-12-25T10:00:00Z';
const approvedAt = '2026-12-25T10:05:00Z';
const actualTransferAt = '2026-12-25T17:15:00+07:00';
const recordedAt = '2026-12-25T10:18:00Z';
const verifiedAt = '2026-12-25T10:20:00Z';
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
  evidenceSource: null as string | null,
  actualTransferAt: null as string | null,
  evidenceRecordedAt: null as string | null,
  collectionObservedAt: time as string | null,
  approvedAt: null as string | null,
  collectionChronology: 'DOCUMENTARY_CONFIRMATION_REQUIRED',
  evidenceRevision: null as string | null,
  verifiedAt: null as string | null,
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
    mode?: 'maker' | 'checker' | 'executor' | 'verifier' | 'reader' | 'actorA' | 'actorB';
    missingEvidence?: boolean;
    chronology?: 'MISSING_TRUSTED_MILESTONE' | 'CONTRADICTORY' | 'EQUAL_INSTANT';
    staleChronology?: boolean;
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
  if (item.state !== 'REQUESTED') item.approvedAt = approvedAt;
  if (opts.state === 'VERIFY_PENDING' || opts.state === 'SETTLED')
    item = {
      ...item,
      checkerId: 'checker-fixture',
      executorId: 'executor-fixture',
      settlementAccount: 'SHOP-FIXTURE',
      settlementReference: 'RF-EVIDENCE-01',
      settlementCurrency: 'VND',
      settlementAmount: '500000',
      evidenceRef: 'DOC-FIXTURE-01',
      evidenceSource: opts.missingEvidence ? null : 'BANK_TRANSFER_RECEIPT',
      actualTransferAt: opts.missingEvidence
        ? null
        : opts.chronology === 'CONTRADICTORY'
          ? '2026-12-25T17:04:00+07:00'
          : opts.chronology === 'EQUAL_INSTANT'
            ? '2026-12-25T17:05:00+07:00'
            : actualTransferAt,
      approvedAt: opts.chronology === 'MISSING_TRUSTED_MILESTONE' ? null : approvedAt,
      evidenceRecordedAt: opts.missingEvidence ? null : recordedAt,
      evidenceRevision: opts.missingEvidence ? null : '1',
      verifiedAt: opts.state === 'SETTLED' ? verifiedAt : null,
    };
  let exists = opts.existing !== false;
  let lose = opts.lost;
  let stale = opts.stale;
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const requests: string[] = [];
  const history: unknown[] = [];
  const receipts = new Map<string, typeof sampleCase>();
  const mode = opts.mode ?? 'checker';
  const canRequest = mode === 'maker' || mode === 'actorA';
  const canApprove = mode === 'checker' || mode === 'actorB';
  const canExecute = mode === 'executor' || mode === 'actorA';
  let canVerify = mode === 'verifier' || mode === 'actorB';
  if (mode === 'actorA' || mode === 'actorB') {
    item.makerId = 'actor-A';
    if (item.state !== 'REQUESTED') item.checkerId = 'actor-B';
    if (['EXECUTING', 'UNKNOWN', 'VERIFY_PENDING', 'SETTLED'].includes(item.state))
      item.executorId = 'actor-A';
  }
  const chronologyStatus = () => {
    if (!['VERIFY_PENDING', 'SETTLED'].includes(item.state)) return 'PENDING_TRANSFER_PROOF';
    if (!item.collectionObservedAt || !item.approvedAt) return 'MISSING_TRUSTED_MILESTONE';
    if (!item.actualTransferAt || Date.parse(item.actualTransferAt) < Date.parse(item.approvedAt))
      return 'CONTRADICTORY';
    return 'DOCUMENTARY_CONFIRMATION_REQUIRED';
  };
  const actions = () => {
    if (!flag || !exists) return [];
    if (mode === 'actorA' && item.state === 'APPROVED') return ['begin', 'cancel'];
    if (canRequest && ['REQUESTED', 'APPROVED'].includes(item.state)) return ['cancel'];
    if (canApprove && item.state === 'REQUESTED') return ['approve', 'reject'];
    if (canExecute)
      return item.state === 'APPROVED'
        ? ['begin']
        : item.state === 'EXECUTING'
          ? ['submit-evidence', 'mark-unknown']
          : item.state === 'UNKNOWN'
            ? ['submit-evidence']
            : [];
    if (canVerify)
      return item.state === 'VERIFY_PENDING'
        ? chronologyStatus() === 'DOCUMENTARY_CONFIRMATION_REQUIRED'
          ? ['verify', 'release']
          : ['release']
        : item.state === 'UNKNOWN'
          ? ['release']
          : [];
    return [];
  };
  const dto = () => ({ ...item, chronologyStatus: chronologyStatus(), allowedActions: actions() });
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
          canRequest: allowed && canRequest,
          canApprove: allowed && canApprove,
          canExecute: allowed && canExecute,
          canVerify: allowed && canVerify,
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
          if (!canRequest) return err(403, 'FORBIDDEN');
          exists = true;
          item = {
            ...sampleCase,
            state: 'REQUESTED',
            amount: String(body.amount),
            makerId: mode === 'actorA' ? 'actor-A' : '1',
            reason: String(body.reason),
          };
        } else {
          const action = name.split('/').at(-1)!;
          if (!actions().includes(action)) return err(403, 'FORBIDDEN');
          if (action === 'verify' && body.confirmedCollectionBeforeTransfer !== true)
            return err(400, 'INVALID_REQUEST');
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
          if (action === 'approve') {
            item.checkerId = mode === 'actorB' ? 'actor-B' : 'checker-fixture';
            item.approvedAt = approvedAt;
          }
          if (action === 'begin')
            item.executorId = mode === 'actorA' ? 'actor-A' : 'executor-fixture';
          if (action === 'submit-evidence') {
            item = {
              ...item,
              settlementAccount: String(body.settlementAccount),
              settlementReference: String(body.settlementReference),
              settlementCurrency: String(body.settlementCurrency),
              settlementAmount: String(body.settlementAmount),
              evidenceRef: String(body.evidenceRef),
              evidenceSource: String(body.evidenceSource),
              actualTransferAt: String(body.actualTransferAt),
              evidenceRecordedAt: recordedAt,
              evidenceRevision: item.writeVersion,
            };
          }
          if (action === 'verify') {
            item.verifiedAt = verifiedAt;
            item.verifierId = mode === 'actorB' ? 'actor-B' : 'verifier-fixture';
          }
          history.push({
            revision: item.writeVersion,
            actorId: '1',
            action,
            reason: body.reason,
            beforeState,
            afterState: item.state,
            createdAt: time,
            collectionObservedAt: item.collectionObservedAt,
            approvedAt: item.approvedAt,
            collectionChronology: item.collectionChronology,
            confirmedCollectionBeforeTransfer:
              action === 'verify' ? body.confirmedCollectionBeforeTransfer : null,
            ...(['submit-evidence', 'verify'].includes(action)
              ? {
                  evidenceRef: item.evidenceRef,
                  evidenceSource: item.evidenceSource,
                  actualTransferAt: item.actualTransferAt,
                  evidenceRecordedAt: item.evidenceRecordedAt,
                  evidenceRevision: item.evidenceRevision,
                  verifiedAt: item.verifiedAt,
                }
              : {}),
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
    contradictChronology: () => {
      item.approvedAt = '2026-12-25T10:16:00Z';
    },
    revokeVerify: () => {
      canVerify = false;
    },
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
  const toggle = page.getByRole('button', { name: 'Xem hoàn tiền ngoài quy trình đổi trả' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(
    page.getByRole('heading', { name: 'Hoàn tiền ngoài quy trình đổi trả', exact: true }),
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
    page.getByRole('heading', { name: 'Hoàn tiền ngoài quy trình đổi trả', exact: true }),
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
  await page.getByRole('button', { name: 'Xem hoàn tiền ngoài quy trình đổi trả' }).click();
  await expect(page.getByText('Tối đa còn hoàn (hệ thống)')).toBeVisible();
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
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.')).toBeVisible();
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
  await page.getByRole('button', { name: 'Xem hoàn tiền ngoài quy trình đổi trả' }).click();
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
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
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
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].path).toBe('/' + caseId + '/release');
});
test('F08 evidence requires single-transfer attestation and source currency; no actual transfer UI', async ({
  page,
}, info) => {
  const f = await setup(page, { mode: 'actorA', state: 'EXECUTING' });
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
  // No inferred/default transfer time or evidence source.
  await expect(d.getByLabel('Thời điểm hoàn thực tế')).toHaveValue('');
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(d.getByRole('alert')).toContainText('Chọn nguồn chứng từ');
  expect(f.writes).toHaveLength(0);
  await d.getByLabel('Nguồn chứng từ').selectOption('BANK_TRANSFER_RECEIPT');
  await d.getByLabel('Thời điểm hoàn thực tế').fill('2026-12-25T17:15:00');
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(d.getByRole('alert')).toContainText('múi giờ');
  expect(f.writes).toHaveLength(0);
  await d.getByLabel('Thời điểm hoàn thực tế').fill(actualTransferAt);
  await page.screenshot({ path: info.outputPath('REF-104-executor-evidence-dialog.png') });
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body).toMatchObject({
    settlementCurrency: 'VND',
    settlementAmount: '500000',
    evidenceKind: 'SINGLE_TRANSFER',
    evidenceSource: 'BANK_TRANSFER_RECEIPT',
    actualTransferAt,
  });
  await expect(page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền' })).toHaveCount(0);
  await expect(page.getByText('2026-12-25 17:15:00+07:00').first()).toBeVisible();
  await expect(page.getByText('2026-12-25 10:18:00Z').first()).toBeVisible();
  const history = page.getByRole('region', { name: 'Lịch sử đối soát' });
  await expect(history.getByText('2026-12-25 17:15:00+07:00')).toBeVisible();
  await expect(history.getByText('2026-12-25 10:18:00Z')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('R2-REF-104-evidence-readback.png'),
    fullPage: true,
  });
});
test('F08 independent verifier confirms exact stored evidence rather than requesting provider', async ({
  page,
}, info) => {
  const f = await setup(page, { mode: 'actorB', state: 'VERIFY_PENDING' });
  await openCase(page);
  await expect(page.getByText('RF-EVIDENCE-01')).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Xác nhận đối soát hoàn tiền' });
  await expect(d.getByText('2026-12-25 17:15:00+07:00')).toBeVisible();
  await expect(d.getByText('2026-12-25 10:18:00Z')).toBeVisible();
  await expect(d.getByText('Chứng từ chuyển khoản ngân hàng')).toBeVisible();
  await expect(d.getByText('2026-12-25 10:00:00Z')).toBeVisible();
  await expect(d.getByText('2026-12-25 10:05:00Z')).toBeVisible();
  await expect(d.getByLabel('Thời điểm hoàn thực tế')).toHaveCount(0);
  await d.getByLabel('Lý do quyết định').fill('Kiểm chứng fixture độc lập');
  await page.screenshot({ path: info.outputPath('REF-105-verifier-dialog.png') });
  await d.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(d.getByRole('alert')).toContainText('Cần đối chiếu chứng từ gốc');
  expect(f.writes).toHaveLength(0);
  await d.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  await d.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body).toMatchObject({
    confirmedSingleTransfer: true,
    confirmedCollectionBeforeTransfer: true,
    writeVersion: '1',
  });
  expect(f.writes[0].body).not.toHaveProperty('settlementReference');
  expect(f.writes[0].body).not.toHaveProperty('actualTransferAt');
  expect(f.writes[0].body).not.toHaveProperty('evidenceSource');
  await expect(page.getByText('2026-12-25 10:20:00Z').first()).toBeVisible();
  await expect(page.getByText('2026-12-25 17:15:00+07:00').first()).toBeVisible();
  await expect(page.getByText('2026-12-25 10:18:00Z').first()).toBeVisible();
  const history = page.getByRole('region', { name: 'Lịch sử đối soát' });
  await expect(history.getByText('2026-12-25 10:20:00Z')).toBeVisible();
  await expect(
    history.getByText('Đã đối chiếu chứng từ về trình tự thu tiền, phê duyệt, hoàn tiền'),
  ).toBeVisible();
  await expect(history.getByText('2026-12-25 17:15:00+07:00')).toBeVisible();
  await expect(history.getByText('2026-12-25 10:18:00Z')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('R2-REF-105-settled-readback.png'),
    fullPage: true,
  });
});
test('F08 R1 maker may begin execution and checker may verify with separate current grant', async ({
  page,
}) => {
  const a = await setup(page, { mode: 'actorA', state: 'APPROVED' });
  await openCase(page);
  await expect(page.getByRole('button', { name: 'Duyệt yêu cầu', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bắt đầu xử lý thủ công', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do quyết định').fill('A ghi nhận bắt đầu');
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByRole('button', { name: 'Ghi nhận chứng từ', exact: true })).toBeVisible();
  expect(a.writes).toHaveLength(1);
  expect(a.writes[0].path).toBe('/' + caseId + '/begin');
  await expect(page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền' })).toHaveCount(0);
});
test('F08 R1 stale evidence verification revision denies submission', async ({ page }) => {
  const f = await setup(page, { mode: 'actorB', state: 'VERIFY_PENDING' });
  await openCase(page);
  const action = page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true });
  await action.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu chứng từ');
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  f.stale();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(
    page.getByText('Yêu cầu đã thay đổi hoặc không còn quyền.', { exact: false }),
  ).toBeVisible();
  expect(f.writes).toHaveLength(0);
  await expect(action).toHaveCount(0);
});
test('F08 R1 revoked verification permission with otherwise valid stored evidence denies submission', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'actorB', state: 'VERIFY_PENDING' });
  await openCase(page);
  const action = page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true });
  await action.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu lần hai');
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  f.revokeVerify();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(
    page.getByText('Không còn quyền thực hiện yêu cầu hoặc tính năng đang tắt.', { exact: false }),
  ).toBeVisible();
  expect(f.writes).toHaveLength(0);
  await expect(action).toHaveCount(0);
});
test('F08 R1 incomplete legacy evidence is readable but cannot be verified', async ({ page }) => {
  const f = await setup(page, { mode: 'actorB', state: 'VERIFY_PENDING', missingEvidence: true });
  await openCase(page);
  await expect(page.getByText('RF-EVIDENCE-01')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }),
  ).toHaveCount(0);
  expect(f.writes).toHaveLength(0);
});
test('F08 R2 missing trusted approval and contradictory source chronology retain proof and hold', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const f = await setup(page, {
    mode: 'actorB',
    state: 'VERIFY_PENDING',
    chronology: 'MISSING_TRUSTED_MILESTONE',
  });
  await openCase(page);
  await expect(
    page.getByText('Thiếu mốc thời gian thu tiền đã quan sát', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('RF-EVIDENCE-01')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }),
  ).toHaveCount(0);
  expect(f.writes).toHaveLength(0);
  await page.screenshot({
    path: info.outputPath('R2-REF-105-missing-approval.png'),
    fullPage: true,
  });
  const context = await browser.newContext({ baseURL });
  try {
    const other = await context.newPage();
    const g = await setup(other, {
      mode: 'actorB',
      state: 'VERIFY_PENDING',
      chronology: 'CONTRADICTORY',
    });
    await openCase(other);
    await expect(other.getByText('Trình tự thời gian mâu thuẫn', { exact: false })).toBeVisible();
    await expect(other.getByText('RF-EVIDENCE-01')).toBeVisible();
    await expect(
      other.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }),
    ).toHaveCount(0);
    expect(g.writes).toHaveLength(0);
    await other.screenshot({
      path: info.outputPath('R2-REF-105-contradiction.png'),
      fullPage: true,
    });
  } finally {
    await context.close();
  }
});
test('F08 R2 equal instant different offsets and explicit documentary confirmation', async ({
  page,
}) => {
  const f = await setup(page, {
    mode: 'actorB',
    state: 'VERIFY_PENDING',
    chronology: 'EQUAL_INSTANT',
  });
  await openCase(page);
  await page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('2026-12-25 17:05:00+07:00')).toBeVisible();
  await expect(dialog.getByText('2026-12-25 10:05:00Z')).toBeVisible();
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu chứng từ nguồn');
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  expect(f.writes[0].body).toMatchObject({
    confirmedCollectionBeforeTransfer: true,
    confirmedSingleTransfer: true,
  });
});
test('F08 R2 chronology changes before confirmation fail closed, no POST or release fallback', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'actorB', state: 'VERIFY_PENDING' });
  await openCase(page);
  await page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu chứng từ nguồn');
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  f.contradictChronology();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(
    page.getByText('Yêu cầu đã thay đổi hoặc không còn quyền.', { exact: false }),
  ).toBeVisible();
  expect(f.writes).toHaveLength(0);
  await expect(page.getByText('Trình tự thời gian mâu thuẫn', { exact: false })).toBeVisible();
});
test('F08 R2 lost verification response preserves documentary attestation in same-key recovery', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'actorB', state: 'VERIFY_PENDING', lost: true });
  await openCase(page);
  await page.getByRole('button', { name: 'Xác nhận đối soát hoàn tiền', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu chứng từ nguồn');
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Chưa xác định kết quả lệnh trước.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  await page.reload();
  await page.getByRole('button', { name: 'Phục hồi cùng lệnh' }).click();
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu chứng từ nguồn');
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng độc lập đúng một/ }).check();
  await dialog.getByRole('button', { name: 'Gửi lại cùng khóa' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Cần đối chiếu chứng từ gốc');
  expect(f.writes).toHaveLength(1);
  await dialog.getByRole('checkbox', { name: /Tôi đã kiểm chứng chứng từ nguồn/ }).check();
  await dialog.getByRole('button', { name: 'Gửi lại cùng khóa' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(2);
  expect(f.writes[1].body).toEqual(f.writes[0].body);
});
async function fillEvidence(dialog: ReturnType<Page['getByRole']>, value = actualTransferAt) {
  await dialog.getByLabel('Lý do quyết định').fill('Đối chiếu chứng từ fixture');
  await dialog.getByLabel('Nguồn chứng từ').selectOption('BANK_TRANSFER_RECEIPT');
  await dialog.getByLabel('Thời điểm hoàn thực tế').fill(value);
  await dialog.getByLabel('Bí danh tài khoản đối soát').fill('SHOP-FIXTURE');
  await dialog.getByLabel('Tham chiếu khoản hoàn thực tế duy nhất').fill('RF-FIXTURE-123');
  await dialog.getByLabel('Số tiền từ chứng từ').fill('500000');
  await dialog.getByLabel('Tham chiếu chứng từ đã lược bỏ').fill('DOC-FIXTURE-123');
  await dialog.getByRole('checkbox').check();
}
test('F08 R1 lost evidence response keeps timestamp and source in exact original intent, not browser storage', async ({
  page,
}) => {
  const f = await setup(page, { mode: 'actorA', state: 'EXECUTING', lost: true });
  await openCase(page);
  await page.getByRole('button', { name: 'Ghi nhận chứng từ', exact: true }).click();
  await fillEvidence(page.getByRole('dialog'));
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận ghi nhận' }).click();
  await expect(page.getByText('Chưa xác định kết quả lệnh trước.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  const stored = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('locen-f08-recovery:'))
      .map((k) => localStorage.getItem(k))
      .join(''),
  );
  expect(stored).not.toContain(actualTransferAt);
  expect(stored).not.toContain('BANK_TRANSFER_RECEIPT');
  await page.reload();
  await page.getByRole('button', { name: 'Phục hồi cùng lệnh' }).click();
  const dialog = page.getByRole('dialog');
  await fillEvidence(dialog, '2026-12-25T17:16:00+07:00');
  await dialog.getByLabel('Tiền tệ gốc đối soát').fill('VND');
  await dialog.getByRole('button', { name: 'Gửi lại cùng khóa' }).click();
  await expect(page.getByText('Còn lệnh chưa xác định.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(1);
  await page.getByRole('button', { name: 'Phục hồi cùng lệnh' }).click();
  await fillEvidence(dialog);
  await dialog.getByLabel('Tiền tệ gốc đối soát').fill('VND');
  await dialog.getByRole('button', { name: 'Gửi lại cùng khóa' }).click();
  await expect(page.getByText('Đã nhận biên nhận từ hệ thống.', { exact: false })).toBeVisible();
  expect(f.writes).toHaveLength(2);
  expect(f.writes[1].body).toEqual(f.writes[0].body);
  await expect(page.getByText('2026-12-25 17:15:00+07:00').first()).toBeVisible();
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
    page.getByRole('heading', { name: 'Tra cứu giao dịch theo Mã thanh toán' }),
  ).toBeVisible();
  await page.getByLabel('Mã thanh toán').fill(paymentId);
  await page.getByRole('button', { name: 'Tra giao dịch', exact: true }).click();
  await expect(page.getByText('Tối đa còn hoàn (hệ thống)')).toBeVisible();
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
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  });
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

async function affectedModal(page: Page, stage: 3 | 4 | 5, path: string) {
  await setup(page, {
    mode: stage === 4 ? 'actorA' : 'actorB',
    state: stage === 3 ? 'REQUESTED' : stage === 4 ? 'EXECUTING' : 'VERIFY_PENDING',
  });
  if (path.includes('native-125')) {
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight])).toEqual([1152, 720]);
  }
  await openCase(page);
  const label =
    stage === 3
      ? 'Duyệt yêu cầu'
      : stage === 4
        ? 'Ghi nhận chứng từ'
        : 'Xác nhận đối soát hoàn tiền';
  const trigger = page.getByRole('button', { name: label, exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: label });
  const footer = dialog.locator('.overlay-actions');
  const bounds = () =>
    footer.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const b = el.querySelector('button')!.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return {
        top: r.top,
        bottom: r.bottom,
        right: r.right,
        viewport: innerWidth,
        height: innerHeight,
        scroll: document.documentElement.scrollWidth,
        hit: !!hit && el.contains(hit),
      };
    });
  const first = await bounds();
  if (path.includes('native-125')) {
    expect([first.viewport, first.height]).toEqual([1152, 720]);
    expect(await page.evaluate(() => devicePixelRatio)).toBe(1.25);
  }
  expect(first.top).toBeGreaterThanOrEqual(0);
  expect(first.bottom).toBeLessThanOrEqual(first.height + 1);
  expect(first.right).toBeLessThanOrEqual(first.viewport + 1);
  expect(first.scroll).toBeLessThanOrEqual(first.viewport + 1);
  expect(first.hit).toBeTruthy();
  await dialog.getByRole('button', { name: 'Xác nhận ghi nhận' }).focus();
  await page.keyboard.press('Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  if (stage !== 3) {
    const provenance =
      stage === 4
        ? dialog.getByLabel('Nguồn chứng từ')
        : dialog.getByText('Nguồn chứng từ đã lưu', { exact: true });
    await provenance.scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
    await page.screenshot({ path: path.replace('.png', '-source.png'), animations: 'disabled' });
    await dialog
      .getByRole('checkbox', stage === 5 ? { name: /Tôi đã kiểm chứng chứng từ nguồn/ } : {})
      .scrollIntoViewIfNeeded();
    const later = await bounds();
    expect(later.top).toBeCloseTo(first.top, 0);
    expect(later.hit).toBeTruthy();
  }
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  });
  await page.screenshot({ path, animations: 'disabled' });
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
  test(
    'F08 R2 impacted REF-103/104/105 keyboard responsive ' + width + 'x' + height,
    async ({ page, browser, baseURL }, info) => {
      await page.setViewportSize({ width, height });
      await affectedModal(page, 3, info.outputPath('R2-REF-103-' + width + 'x' + height + '.png'));
      for (const stage of [4, 5] as const) {
        const context = await browser.newContext({
          baseURL,
          viewport: { width, height },
          locale: 'vi-VN',
          timezoneId: 'Asia/Ho_Chi_Minh',
        });
        try {
          await affectedModal(
            await context.newPage(),
            stage,
            info.outputPath('R2-REF-10' + stage + '-' + width + 'x' + height + '.png'),
          );
        } finally {
          await context.close();
        }
      }
    },
  );
}
test('F08 R2 impacted REF-103/104/105 native Chromium Page Zoom 125%', async ({
  baseURL,
}, info) => {
  for (const stage of [3, 4, 5] as const) {
    const profile = await mkdtemp(join(tmpdir(), 'f08-r1-native-'));
    try {
      const context = await chromium.launchPersistentContext(profile, {
        baseURL,
        channel: 'chromium',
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
        await settings.close();
        const page = await context.newPage();
        await affectedModal(page, stage, info.outputPath('R2-REF-10' + stage + '-native-125.png'));
      } finally {
        await context.close();
      }
    } finally {
      await rm(profile, { force: true, recursive: true });
    }
  }
});
