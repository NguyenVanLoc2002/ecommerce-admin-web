// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse, PaginatedResponse } from '@/shared/types/api.types';
import type { InventoryStock } from '../types/inventory.types';
import type {
  InventoryCountJob,
  InventoryCountLine,
  InventoryExportRequest,
  InventoryPermissions,
} from '../types/inventoryExcel.types';

const BASE = 'http://localhost:8080/api/v1';
const INVENTORY = '/admin/inventories';
const COUNTS = `${INVENTORY}/count-imports`;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NORTH = '67000000-0000-4000-8000-000000000011';
const NORTH_FIRST = '67000000-0000-4000-8002-000000000001';
const SOUTH_FIRST = '67000000-0000-4000-8002-000000000002';
const VARIANT = '67000000-0000-4000-8001-000000000001';

function request(path: string, token: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(BASE + path, { ...init, headers, signal: AbortSignal.timeout(10_000) });
}

function post(path: string, token: string, body: object) {
  return request(path, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function data<T>(response: Response, status = 200): Promise<T> {
  expect(response.status).toBe(status);
  return ((await response.json()) as ApiResponse<T>).data;
}

async function login(email: string) {
  const result = await data<{ tokens: { accessToken: string } }>(
    await post('/auth/login', '', { email, password: 'AdminFixture123' }),
  );
  return result.tokens.accessToken;
}

function download(token: string, body: InventoryExportRequest) {
  return post(`${INVENTORY}/export`, token, body);
}

async function workbook(response: Response, rows: number, warehouses: number) {
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe(XLSX);
  expect(response.headers.get('content-disposition')).toMatch(/inventory-count-[\w-]+\.xlsx/);
  expect(response.headers.get('x-inventory-row-count')).toBe(String(rows));
  expect(response.headers.get('x-inventory-warehouse-count')).toBe(String(warehouses));
  const bytes = await response.arrayBuffer();
  expect(Buffer.from(bytes).subarray(0, 2).toString()).toBe('PK');
  return bytes;
}

function fill(bytes: ArrayBuffer, north: number, south: number) {
  const file = execFileSync(
    'python3',
    ['ci/fill-inventory-workbook.py', JSON.stringify({ 'CI67-NORTH': north, 'CI67-SOUTH': south })],
    { input: Buffer.from(bytes) },
  );
  return new Blob([new Uint8Array(file)], { type: XLSX });
}

function upload(token: string, file: Blob) {
  const body = new FormData();
  body.append('file', file, 'count.xlsx');
  return request(COUNTS, token, { method: 'POST', body });
}

async function preview(token: string, file: Blob, expected: InventoryCountJob['status']) {
  const queued = await data<InventoryCountJob>(await upload(token, file), 202);
  expect(queued.status).toBe('QUEUED');
  const statusUrl = `${COUNTS}/${queued.batchId}`;
  await expect
    .poll(async () => data<InventoryCountJob>(await request(statusUrl, token)), {
      timeout: 15_000,
      interval: 250,
    })
    .toMatchObject({ status: expected });
  return data<InventoryCountJob>(await request(statusUrl, token));
}

function confirm(token: string, job: InventoryCountJob) {
  return post(`${COUNTS}/${job.batchId}/commit`, token, { previewToken: job.previewToken });
}

describe.runIf(process.env.ADMIN_INVENTORY_EXCEL_FIXTURE === '1')(
  'AW #67 with the isolated backend',
  () => {
    let admin: string;
    let secondSession: string;
    let staff: string;
    let writeOnly: string;
    let superAdmin: string;

    beforeAll(async () => {
      [admin, secondSession, staff, writeOnly, superAdmin] = await Promise.all([
        login('admin-ci@example.test'),
        login('admin-ci@example.test'),
        login('customer-ci-staff@example.test'),
        login('inventory-ci-write@example.test'),
        login('inventory-ci-super@example.test'),
      ]);
    }, 20_000);

    it('exports template, all, every filtered page, and exact stock IDs from both pages', async () => {
      const [first, second] = await Promise.all(
        [0, 1].map(async (page) =>
          data<PaginatedResponse<InventoryStock>>(
            await request(`${INVENTORY}?keyword=AW67&page=${page}&size=20`, admin),
          ),
        ),
      );
      expect(first.items).toHaveLength(20);
      expect(second.items).toHaveLength(2);
      expect(second.totalItems).toBe(22);

      await workbook(await download(admin, { mode: 'TEMPLATE' }), 0, 0);
      await workbook(await download(admin, { mode: 'ALL' }), 22, 2);
      await workbook(
        await download(admin, { mode: 'FILTERED', filter: { keyword: 'AW67' } }),
        22,
        2,
      );
      await workbook(
        await download(admin, {
          mode: 'FILTERED',
          filter: { keyword: 'AW67', warehouseId: NORTH },
        }),
        11,
        1,
      );
      await workbook(
        await download(admin, {
          mode: 'SELECTED',
          inventoryIds: [first.items[0].id, second.items[1].id],
        }),
        2,
        2,
      );
      expect((await download(staff, { mode: 'TEMPLATE' })).status).toBe(403);
      expect((await download(writeOnly, { mode: 'ALL' })).status).toBe(403);
      const access = await data<InventoryPermissions>(
        await request('/admin/permissions/me', writeOnly),
      );
      expect(access.permissions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'inventory.export', allowed: false }),
          expect.objectContaining({ code: 'inventory.write', allowed: true }),
        ]),
      );
    }, 20_000);

    it('previews the same SKU in two warehouses and replays confirmation without writing twice', async () => {
      const bytes = await workbook(
        await download(admin, {
          mode: 'SELECTED',
          inventoryIds: [NORTH_FIRST, SOUTH_FIRST],
        }),
        2,
        2,
      );
      const invalid = await preview(admin, fill(bytes, 3, 0), 'INVALID');
      expect(invalid.summary).toMatchObject({ rows: 2, decreases: 1, errors: 1 });
      expect((await confirm(admin, invalid)).status).toBe(409);
      const report = await request(`${COUNTS}/${invalid.batchId}/result`, admin);
      expect(report.status).toBe(200);
      expect(report.headers.get('content-type')).toBe(XLSX);

      const ready = await preview(admin, fill(bytes, 12, 0), 'READY');
      expect(ready.batchId).toBe(invalid.batchId);
      expect(ready.previewToken).not.toBe(invalid.previewToken);
      expect(ready.summary).toMatchObject({ increases: 1, decreases: 1, errors: 0, reserved: 4 });
      const path = `${COUNTS}/${ready.batchId}`;
      const rows = await data<PaginatedResponse<InventoryCountLine>>(
        await request(`${path}/rows?size=1&page=1`, admin),
      );
      expect(rows).toMatchObject({ totalItems: 2, page: 1 });
      expect(rows.items[0]).toMatchObject({
        source: { sku: '00001', warehouseCode: 'CI67-SOUTH', countedOnHand: 0 },
        delta: -3,
      });
      expect((await request(path, superAdmin)).status).toBe(404);
      expect((await request(`${path}/result`, staff)).status).toBe(403);
      expect((await upload(staff, fill(bytes, 12, 0))).status).toBe(403);

      const results = await Promise.all(
        [confirm(admin, ready), confirm(secondSession, ready)].map(async (response) =>
          data<InventoryCountJob>(await response),
        ),
      );
      expect(results[0]).toMatchObject({ status: 'COMMITTED' });
      expect(results[1]).toEqual(results[0]);
      expect(await data<InventoryCountJob>(await request(path, secondSession))).toEqual(results[0]);
      const movements = await data<PaginatedResponse<{ referenceId: string }>>(
        await request(`${INVENTORY}/movements?variantId=${VARIANT}`, admin),
      );
      expect(
        movements.items.filter(({ referenceId }) => referenceId === ready.batchId),
      ).toHaveLength(2);
    }, 45_000);

    it('requires fresh preview after a concurrent inventory change and honors owner permission revocation', async () => {
      const inventoryIds = ['67000000-0000-4000-8002-000000000003'];
      const exportFresh = async () =>
        workbook(await download(admin, { mode: 'SELECTED', inventoryIds }), 1, 1);
      const original = await preview(admin, fill(await exportFresh(), 12, 0), 'READY');
      const adjustment = await post(`${INVENTORY}/adjust`, secondSession, {
        warehouseId: NORTH,
        variantId: '67000000-0000-4000-8001-000000000002',
        movementType: 'ADJUST',
        quantity: 1,
      });
      expect(adjustment.status).toBe(200);
      expect(await data<InventoryCountJob>(await confirm(admin, original), 409)).toMatchObject({
        status: 'CONFLICT',
      });

      const fresh = await preview(admin, fill(await exportFresh(), 12, 0), 'READY');
      expect(fresh.batchId).not.toBe(original.batchId);
      expect(fresh.summary).toMatchObject({ beforeOnHand: 10, afterOnHand: 12 });
      const owner = await data<{ userId: string }>(await request('/admin/permissions/me', admin));
      const permission = `/admin/users/${owner.userId}/permissions`;
      const change = async (mode: 'DENY' | 'INHERIT') => {
        const { version } = await data<{ version: string }>(await request(permission, superAdmin));
        const response = await request(`${permission}/inventory.write/override`, superAdmin, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scope: { type: 'GLOBAL', key: '' },
            mode,
            version,
            reason: 'AW67 test',
          }),
        });
        expect(response.status).toBe(200);
      };
      await change('DENY');
      try {
        expect((await confirm(admin, fresh)).status).toBe(403);
        expect((await request(`${COUNTS}/${fresh.batchId}/result`, admin)).status).toBe(403);
        await workbook(await download(admin, { mode: 'TEMPLATE' }), 0, 0);
      } finally {
        await change('INHERIT');
      }
      expect(await data<InventoryCountJob>(await confirm(admin, fresh))).toMatchObject({
        status: 'COMMITTED',
      });
    }, 45_000);
  },
);
