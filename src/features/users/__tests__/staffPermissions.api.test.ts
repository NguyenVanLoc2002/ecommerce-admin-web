// @vitest-environment node

import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse, PaginatedResponse } from '@/shared/types/api.types';
import type { Detail, Summary } from '@/features/finance/financeTypes';
import type { AuditLogDetails } from '@/features/audit-log';
import { GLOBAL_SCOPE } from '../types/staffPermission.types';
import type {
  OverrideMode,
  StaffOverridePreview,
  StaffPermissions,
  StaffRolePreview,
} from '../types/staffPermission.types';
import type { AdminUser, AssignableAdminUserRole } from '../types/user.types';

const API = 'http://localhost:8080/api/v1';
const USERS = '/admin/users';
const SUPER_ADMIN_EMAIL = 'staff-permissions-ci@example.test';

function request(path: string, token = '', method = 'GET', body?: object) {
  return fetch(API + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

async function payload<T>(response: Response, status = 200) {
  const body = (await response.json()) as ApiResponse<T>;
  expect(response.status, body.message).toBe(status);
  return body.data;
}

async function login(email: string) {
  const { tokens } = await payload<{ tokens: { accessToken: string } }>(
    await request('/auth/login', '', 'POST', { email, password: 'AdminFixture123' }),
  );
  return tokens.accessToken;
}

async function createStaff(token: string, roles: AssignableAdminUserRole[]) {
  return payload<AdminUser>(
    await request(USERS, token, 'POST', {
      email: `staff-permissions-${crypto.randomUUID()}@example.test`,
      password: 'AdminFixture123',
      firstName: 'Permissions QA',
      roles,
      reason: 'Create an isolated staff permissions fixture',
    }),
    201,
  );
}

function override(
  id: string,
  code: string,
  token: string,
  mode: OverrideMode,
  version: string,
  reason: string,
) {
  return request(`${USERS}/${id}/permissions/${code}/override`, token, 'PUT', {
    scope: GLOBAL_SCOPE,
    mode,
    version,
    reason,
  });
}

function readPermissions(id: string, token: string) {
  return request(`${USERS}/${id}/permissions`, token).then((response) =>
    payload<StaffPermissions>(response),
  );
}

function previewOverride(
  id: string,
  code: string,
  token: string,
  mode: OverrideMode,
  version: string,
) {
  return request(`${USERS}/${id}/permissions/${code}/override/preview`, token, 'POST', {
    scope: GLOBAL_SCOPE,
    mode,
    version,
  });
}

describe.runIf(process.env.ADMIN_STAFF_PERMISSIONS_FIXTURE === '1')(
  'AW #69 with the isolated backend',
  () => {
    let admin: string;
    let otherSession: string;

    beforeAll(async () => {
      [admin, otherSession] = await Promise.all([
        login(SUPER_ADMIN_EMAIL),
        login(SUPER_ADMIN_EMAIL),
      ]);
    }, 20_000);

    it('F07 reads the real Backend report snapshot only with explicit current finance permission', async () => {
      const reader = await createStaff(admin, ['ADMIN']);
      const other = await createStaff(admin, ['ADMIN']);
      const [token, otherToken] = await Promise.all([login(reader.email),login(other.email)]);
      const code = 'finance.read', endpoint = '/admin/finance/summary';
      const initial = await readPermissions(reader.id,admin);
      expect(initial.permissions.find(row=>row.code===code)).toMatchObject({allowed:false});
      expect((await request(endpoint,token)).status).toBe(403);
      expect((await request(endpoint,admin)).status).toBe(403);
      const granted=await payload<StaffPermissions>(await override(reader.id,code,admin,'ALLOW',initial.version,'F07 synthetic report read'));
      expect(granted.permissions.find(row=>row.code===code)).toMatchObject({allowed:true,source:'ALLOW'});
      const report=await payload<Summary>(await request(endpoint,token));
      expect(report).toMatchObject({zone:'Asia/Ho_Chi_Minh',currency:'VND',basis:'RECORDED',scope:'GLOBAL',method:'ALL'});
      expect(typeof report.reportToken).toBe('string');
      expect(report.metrics.COD_RECONCILIATION).toMatchObject({coverage:'NOT_AVAILABLE',value:null});
      const detailPath='/admin/finance/transactions?'+new URLSearchParams({reportToken:report.reportToken,metricKey:'NET_RECORDED',page:'0',size:'25'}).toString();
      const detail=await payload<Detail>(await request(detailPath,token));
      expect(detail.asOf).toBe(report.asOf);
      expect(detail.metric).toEqual(report.metrics.NET_RECORDED);
      expect(detail.rows.length).toBeLessThanOrEqual(25);
      const otherPerm=await readPermissions(other.id,admin);
      await payload(await override(other.id,code,admin,'ALLOW',otherPerm.version,'F07 cross actor negative control'));
      expect((await request(detailPath,otherToken)).status).toBe(403);
      const current=await readPermissions(reader.id,admin);
      await payload(await override(reader.id,code,admin,'DENY',current.version,'F07 revoke same session'));
      expect((await request(detailPath,token)).status).toBe(403);
    }, 30000);

    it('F11 grants shipping-policy read to one STAFF account and revokes it on the same session', async () => {
      const staff = await createStaff(admin, ['STAFF']);
      const other = await createStaff(admin, ['STAFF']);
      const staffSession = await login(staff.email);
      const otherStaffSession = await login(other.email);
      const adminSession = await login('admin-ci@example.test');
      const policy = '/admin/policies/shipping';
      const code = 'shipping.policy.read';
      const initial = await readPermissions(staff.id, admin);
      expect(initial.permissions.find(row => row.code === code)).toMatchObject({ allowed: false });
      expect((await request(policy, staffSession)).status).toBe(403);
      expect((await override(staff.id, code, adminSession, 'ALLOW', initial.version, 'Unauthorized delegation')).status).toBe(403);
      const granted = await payload<StaffPermissions>(await override(staff.id, code, admin, 'ALLOW', initial.version, 'F11 isolated read only'));
      expect(granted.permissions.find(row => row.code === code)).toMatchObject({ allowed: true, source: 'ALLOW' });
      expect(await payload(await request(policy + '/capabilities', staffSession))).toMatchObject({
        canRead: true, canEdit: false, canPublish: false, publicationEnabled: false,
      });
      const list = await payload<{ items: { version: number; title: string }[] }>(await request(policy, staffSession));
      expect(list.items.find(row => row.version === 970101)?.title).toBe('F11 synthetic policy');
      expect(await payload(await request(policy + '/970101', staffSession))).toMatchObject({
        version: 970101, revision: 1, canPublishRevision: false,
      });
      const history = await payload<{ items: { revision: number }[] }>(await request(policy + '/970101/history', staffSession));
      expect(history.items.some(row => row.revision === 1)).toBe(true);
      expect((await request(policy, otherStaffSession)).status).toBe(403);
      const draft = { title: 'Unauthorized', content: 'No write', effectiveFrom: '2026-12-01T00:00:00Z' };
      expect((await request(policy, staffSession, 'POST', draft)).status).toBe(403);
      expect((await request(policy + '/970101', staffSession, 'PUT', { revision: 1, draft })).status).toBe(403);
      expect((await request(policy + '/970101/publish', staffSession, 'POST', { revision: 1 })).status).toBe(403);
      expect((await request(policy + '/970101/archive', staffSession, 'POST', { revision: 1 })).status).toBe(403);
      const revoked = await payload<StaffPermissions>(await override(staff.id, code, admin, 'INHERIT', granted.version, 'F11 remove read override'));
      expect(revoked.permissions.find(row => row.code === code)).toMatchObject({ allowed: false });
      for (const endpoint of [policy, policy + '/capabilities', policy + '/970101', policy + '/970101/history']) {
        expect((await request(endpoint, staffSession)).status).toBe(403);
      }
      expect(await payload(await request(policy + '/970101', admin))).toMatchObject({ revision: 1, title: 'F11 synthetic policy' });
    });

    it('F09 explicit account read grant enables scoped queue and same-session revoke denies it', async () => {
      const owner = await createStaff(admin, ['ADMIN']);
      const caller = await login(owner.email);
      const endpoint = '/admin/shipment-exceptions';
      const code = 'shipment.exceptions.read';
      const initial = await readPermissions(owner.id, admin);
      expect(initial.permissions.find(row=>row.code===code)).toMatchObject({allowed:false});
      expect(await payload(await request(endpoint + '/capabilities', caller))).toMatchObject({canRead:false,canManage:false,canClose:false});
      expect((await request(endpoint, caller)).status).toBe(403);
      const unauthorizedAdmin=await login('admin-ci@example.test');
      expect((await override(owner.id,code,unauthorizedAdmin,'ALLOW',initial.version,'Forbidden grant')).status).toBe(403);
      const grant = await payload<StaffPermissions>(await override(owner.id,code,admin,'ALLOW',initial.version,'F09 isolated queue read'));
      expect(grant.permissions.find(row=>row.code===code)).toMatchObject({allowed:true,source:'ALLOW'});
      expect(await payload(await request(endpoint + '/capabilities',caller))).toMatchObject({canRead:true,canManage:false,canClose:false});
      const list = await payload<PaginatedResponse<unknown>>(await request(endpoint+'?page=0&size=20',caller));
      expect(Array.isArray(list.items)).toBe(true);
      expect(typeof list.totalItems).toBe('number');
      for (const facet of ['/filters/warehouses','/filters/assignees']) {
        expect(Array.isArray((await payload<PaginatedResponse<unknown>>(await request(endpoint+facet,caller))).items)).toBe(true);
      }
      const revoked = await payload<StaffPermissions>(await override(owner.id,code,admin,'INHERIT',grant.version,'F09 remove queue read'));
      expect(revoked.permissions.find(row=>row.code===code)).toMatchObject({allowed:false});
      expect(await payload(await request(endpoint + '/capabilities',caller))).toMatchObject({canRead:false});
      for (const path of ['', '/filters/warehouses','/filters/assignees']) {
        expect((await request(endpoint+path,caller)).status).toBe(403);
      }
    }, 20_000);

    it('F08 explicit GLOBAL account read, flag OFF protects writes, same-session revoke denies read', async () => {
      const owner = await createStaff(admin, ['ADMIN']);
      const actor = await login(owner.email);
      const endpoint = '/admin/refund-cases';
      const code = 'payment.refund.cases.read';
      const initial = await readPermissions(owner.id, admin);
      expect(initial.permissions.find(row=>row.code===code)).toMatchObject({allowed:false});
      expect(await payload(await request(endpoint + '/capabilities', actor))).toMatchObject({enabled:false,canRead:false});
      expect((await request(endpoint, actor)).status).toBe(403);
      const unauthorizedAdmin = await login('admin-ci@example.test');
      expect((await override(owner.id,code,unauthorizedAdmin,'ALLOW',initial.version,'Forbidden F08 grant')).status).toBe(403);
      const grant = await payload<StaffPermissions>(await override(owner.id,code,admin,'ALLOW',initial.version,'F08 isolated read'));
      expect(grant.permissions.find(row=>row.code===code)).toMatchObject({allowed:true,source:'ALLOW'});
      expect(await payload(await request(endpoint + '/capabilities',actor))).toMatchObject({enabled:false,canRead:true,canRequest:false,canApprove:false,canExecute:false,canVerify:false});
      expect(Array.isArray((await payload<PaginatedResponse<unknown>>(await request(endpoint+'?page=0&size=20',actor))).items)).toBe(true);
      const revoked = await payload<StaffPermissions>(await override(owner.id,code,admin,'INHERIT',grant.version,'F08 remove read grant'));
      expect(revoked.permissions.find(row=>row.code===code)).toMatchObject({allowed:false});
      expect(await payload(await request(endpoint + '/capabilities',actor))).toMatchObject({canRead:false});
      expect((await request(endpoint,actor)).status).toBe(403);
    }, 20_000);

    it('inherits multiple role grants, applies DENY in an existing session, restores inheritance, and records before/after', async () => {
      const staff = await createStaff(admin, ['ADMIN', 'STAFF']);
      const staffSession = await login(staff.email);
      const code = 'brand.read';
      const initial = await readPermissions(staff.id, admin);
      expect(initial.roles).toEqual(expect.arrayContaining(['ADMIN', 'STAFF']));
      const inherited = initial.permissions.find((row) => row.code === code);
      expect(inherited).toMatchObject({
        source: 'ROLE',
        allowed: true,
        override: null,
      });
      expect(inherited?.inheritedFrom).toEqual(expect.arrayContaining(['ADMIN', 'STAFF']));
      expect((await request('/admin/brands', staffSession)).status).toBe(200);

      const denyPreview = await payload<StaffOverridePreview>(
        await previewOverride(staff.id, code, admin, 'DENY', initial.version),
      );
      expect(denyPreview.before).toEqual(inherited);
      expect(denyPreview.after).toMatchObject({ allowed: false, source: 'DENY', override: 'DENY' });
      expect(await readPermissions(staff.id, admin)).toEqual(initial);
      expect((await request('/admin/brands', staffSession)).status).toBe(200);

      const deny = await payload<StaffPermissions>(
        await override(
          staff.id,
          code,
          admin,
          'DENY',
          denyPreview.version,
          'Revoke access during testing',
        ),
      );
      expect(deny.permissions.find((row) => row.code === code)).toMatchObject({
        source: 'DENY',
        allowed: false,
        override: 'DENY',
      });
      expect((await request('/admin/brands', staffSession)).status).toBe(403);

      const stalePreview = await previewOverride(
        staff.id,
        code,
        otherSession,
        'INHERIT',
        initial.version,
      );
      expect(stalePreview.status).toBe(409);
      expect(await stalePreview.json()).toMatchObject({ code: 'CONCURRENT_MODIFICATION' });

      const stale = await override(
        staff.id,
        code,
        otherSession,
        'ALLOW',
        initial.version,
        'Attempt based on an older view',
      );
      expect(stale.status).toBe(409);
      expect(await stale.json()).toMatchObject({ code: 'CONCURRENT_MODIFICATION' });
      const inheritPreview = await payload<StaffOverridePreview>(
        await previewOverride(staff.id, code, otherSession, 'INHERIT', deny.version),
      );
      expect(inheritPreview.before).toEqual(denyPreview.after);
      expect(inheritPreview.after).toEqual(denyPreview.before);
      const restored = await payload<StaffPermissions>(
        await override(
          staff.id,
          code,
          otherSession,
          'INHERIT',
          inheritPreview.version,
          'Restore role inheritance',
        ),
      );
      expect(restored.permissions.find((row) => row.code === code)).toMatchObject({
        source: 'ROLE',
        allowed: true,
        override: null,
      });
      expect((await request('/admin/brands', staffSession)).status).toBe(200);

      const audit = await payload<
        PaginatedResponse<{ actor: string; entityId: string; details: AuditLogDetails }>
      >(
        await request(
          `/admin/audit-logs?entityType=USER&entityId=${staff.id}&action=STAFF_PERMISSION_OVERRIDE_CHANGED`,
          admin,
        ),
      );
      expect(audit.items).toHaveLength(2);
      for (const entry of audit.items)
        expect(entry).toMatchObject({ actor: SUPER_ADMIN_EMAIL, entityId: staff.id });
      const changes = audit.items.map(
        ({ details }) => JSON.parse(String(details)) as { reason: string },
      );
      expect(changes.find(({ reason }) => reason === 'Revoke access during testing')).toMatchObject(
        {
          code,
          scope: GLOBAL_SCOPE,
          before: { allowed: true },
          after: { allowed: false },
        },
      );
      expect(changes.find(({ reason }) => reason === 'Restore role inheritance')).toMatchObject({
        code,
        scope: GLOBAL_SCOPE,
        before: { override: 'DENY' },
        after: { override: null },
      });
    }, 25_000);

    it('previews role changes, identifies an override to review, and requires a fresh version and reason', async () => {
      const staff = await createStaff(admin, ['ADMIN', 'STAFF']);
      const initial = await readPermissions(staff.id, admin);
      await payload<StaffPermissions>(
        await override(
          staff.id,
          'inventory.write',
          admin,
          'ALLOW',
          initial.version,
          'Grant access during transition',
        ),
      );
      const previewRoles = () =>
        request(`${USERS}/${staff.id}/permissions/preview`, admin, 'POST', {
          roles: ['STAFF'],
        }).then((response) => payload<StaffRolePreview>(response));
      const first = await previewRoles();
      expect(first.reviewRequired).toContain('inventory.write');
      expect(first.changes.find(({ after }) => after.code === 'inventory.write')).toMatchObject({
        before: { source: 'ALLOW', override: 'ALLOW' },
        after: { source: 'ROLE_LIMIT', override: null, allowed: false },
      });
      await payload<StaffPermissions>(
        await override(
          staff.id,
          'brand.read',
          otherSession,
          'DENY',
          first.version,
          'Concurrent update',
        ),
      );
      const save = (permissionVersion: string, reason: string) =>
        request(`${USERS}/${staff.id}`, admin, 'PATCH', {
          roles: ['STAFF'],
          permissionVersion,
          reason,
        });
      expect((await save(first.version, 'Change to staff')).status).toBe(409);
      const fresh = await previewRoles();
      expect(fresh.version).not.toBe(first.version);
      expect((await save(fresh.version, '  ')).status).toBe(422);
      expect(await payload<AdminUser>(await save(fresh.version, 'Change to staff'))).toMatchObject({
        roles: ['STAFF'],
      });
      const final = await readPermissions(staff.id, admin);
      expect(final.permissions.find(({ code }) => code === 'inventory.write')).toMatchObject({
        allowed: false,
        override: null,
      });
      expect(final.permissions.find(({ code }) => code === 'brand.read')).toMatchObject({
        allowed: false,
        override: 'DENY',
      });
    }, 25_000);

    it('rejects self-management and an override without a reason', async () => {
      const own = await payload<StaffPermissions>(await request('/admin/permissions/me', admin));
      expect(
        (await override(own.userId, 'brand.read', admin, 'ALLOW', own.version, 'Self assignment'))
          .status,
      ).toBe(403);
      expect(
        (
          await request(`${USERS}/${own.userId}/permissions/preview`, admin, 'POST', {
            roles: ['ADMIN'],
          })
        ).status,
      ).toBe(403);
      const staff = await createStaff(admin, ['STAFF']);
      const target = await readPermissions(staff.id, admin);
      expect(
        (await override(staff.id, 'brand.read', admin, 'DENY', target.version, '   ')).status,
      ).toBe(422);
      expect((await readPermissions(staff.id, admin)).version).toBe(target.version);
    }, 20_000);
  },
);
