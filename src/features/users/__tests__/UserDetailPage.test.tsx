import '@testing-library/jest-dom/vitest';
import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Router } from '@/app/Router';
import { routes } from '@/constants/routes';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import type { Role } from '@/shared/types/auth.types';
import type { StaffPermissions } from '../types/staffPermission.types';
import type { AdminUser } from '../types/user.types';

const { get, post, put, patch, remove } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('@/shared/lib/axios', () => ({
  apiClient: { get, post, put, patch, delete: remove },
}));
vi.mock('@/features/dashboard', () => ({ DashboardPage: () => null }));
vi.mock('@/features/inventory/hooks/useReservationAccess', () => ({
  useReservationAccess: () => ({ isSuccess: false }),
}));

const account: AdminUser = {
  id: 'e7a45427-3707-4555-a8bf-2b84527b7625',
  firstName: 'Linh',
  lastName: 'Nguyen',
  phoneNumber: '0912345678',
  email: 'linh@example.test',
  roles: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'CUSTOMER'],
  status: 'LOCKED',
  createdAt: '2026-01-03T10:30:00Z',
};
const accountApi = `/admin/users/${account.id}`;
const detailUrl = routes.users.detail(account.id);
const filterSearch = '?keyword=Linh&status=LOCKED&role=ADMIN&sort=email%2Casc&page=2&size=50';
const permissionView: StaffPermissions = {
  userId: account.id,
  roles: ['ADMIN', 'STAFF'],
  active: true,
  scope: { type: 'GLOBAL', key: '' },
  version: '2:7',
  permissions: [
    {
      code: 'brand.read',
      allowed: false,
      source: 'DENY',
      inheritedFrom: ['ADMIN', 'STAFF'],
      override: 'DENY',
      reviewRequired: false,
    },
  ],
};

function apiError(code: string, message: string) {
  return new AppError({
    success: false,
    code,
    message,
    path: accountApi,
    timestamp: '2026-01-03T10:30:00Z',
  });
}

function button(label: string) {
  const match = [...document.querySelectorAll('button')].find(
    (element) =>
      element.textContent?.trim() === label || element.getAttribute('aria-label') === label,
  );
  if (!match) throw new Error(`Missing button: ${label}`);
  return match;
}

function actUi(action: () => void) {
  return act(() => {
    action();
    return Promise.resolve();
  });
}

async function editInput(name: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!input) throw new Error(`Missing input: ${name}`);
  await actUi(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function dialogButton(label: string) {
  const match = [...document.querySelectorAll('[role="dialog"] button')].find(
    (element) => element.textContent?.trim() === label,
  );
  if (!(match instanceof HTMLButtonElement)) throw new Error('Missing dialog button ' + label);
  return match;
}

async function enterReason(value: string) {
  const input = document.querySelector<HTMLTextAreaElement>('textarea[name="reason"]');
  if (!input) throw new Error('Missing reason field');
  await actUi(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
      input,
      value,
    );
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Staff detail routes', () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    notifyManager.setScheduler(queueMicrotask);
    vi.clearAllMocks();
    get.mockReset().mockResolvedValue(account);
    patch.mockReset();
    post.mockReset();
    put.mockReset();
    remove.mockReset().mockResolvedValue(undefined);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await actUi(() => root.unmount());
    queryClient.clear();
    useAuthStore.getState().clear();
    useAuthStore.getState().setAuthResolved(false);
    window.history.replaceState(null, '', '/');
    container.remove();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
    vi.unstubAllGlobals();
  });

  async function render(path: string, role: Role | null = 'ADMIN') {
    window.history.replaceState(null, '', path);
    useAuthStore.setState({
      accessToken: role ? 'test-token' : null,
      role,
      user: role ? { id: 'actor-1', roles: [role] } : null,
      isAuthResolved: true,
    });
    await actUi(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Router />
        </QueryClientProvider>,
      );
    });
  }

  async function onceLoaded() {
    await act(async () => vi.waitFor(() => expect(get).toHaveBeenCalledWith(accountApi)));
    await vi.waitFor(() => expect(container.querySelector('h1')).toHaveTextContent('Linh Nguyen'));
  }

  function simulatePermissionReads() {
    get.mockImplementation((path: string) => {
      if (path === `${accountApi}/permissions`) return Promise.resolve(permissionView);
      if (path === '/admin/permissions/me')
        return Promise.resolve({
          ...permissionView,
          roles: ['SUPER_ADMIN'],
          permissions: [{ code: 'staff.accounts.write', allowed: true }],
        });
      return Promise.resolve(account);
    });
  }

  async function chooseInherit() {
    const select = await vi.waitFor(() => {
      const element = container.querySelector<HTMLSelectElement>(
        'select[aria-label="Thiết lập riêng cho quyền Xem thương hiệu"]',
      );
      expect(element).toBeEnabled();
      if (!element) throw new Error('Missing permission selector');
      return element;
    });
    await actUi(() => {
      select.value = 'INHERIT';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it.each(['ADMIN', 'SUPER_ADMIN'] as const)('F11 per-account policy read is editable only by SUPER_ADMIN (%s)', async (actorRole) => {
    const view: StaffPermissions = {
      ...permissionView,
      roles: ['STAFF'],
      permissions: [
        permissionView.permissions[0],
        { code: 'shipping.policy.read', allowed: false, source: 'DEFAULT_DENY', inheritedFrom: [], override: null, reviewRequired: false },
      ],
    };
    get.mockImplementation((path: string) => {
      if (path === `${accountApi}/permissions`) return Promise.resolve(view);
      if (path === '/admin/permissions/me') return Promise.resolve({
        ...permissionView, roles: [actorRole], permissions: [{ code: 'staff.accounts.write', allowed: true }],
      });
      return Promise.resolve({ ...account, roles: ['STAFF'], status: 'ACTIVE' });
    });
    await render(`${detailUrl}?tab=permissions`, actorRole);
    await vi.waitFor(() => expect(container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem thương hiệu"]')).toBeEnabled());
    const control = container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem chính sách vận chuyển"]');
    if (actorRole === 'SUPER_ADMIN') expect(control).toBeEnabled();
    else expect(control).toBeNull();
  });

  it.each([
    ['ADMIN', 'STAFF', false],
    ['SUPER_ADMIN', 'STAFF', false],
    ['SUPER_ADMIN', 'ADMIN', true],
  ] as const)('F09 GLOBAL per-account override boundary (%s → %s)', async (actorRole, targetRole, allowed) => {
    const view: StaffPermissions = {
      ...permissionView,
      roles: [targetRole],
      permissions: [
        permissionView.permissions[0],
        { code: 'shipment.exceptions.read', allowed: false, source: 'DEFAULT_DENY', inheritedFrom: [], override: null, reviewRequired: false },
      ],
    };
    get.mockImplementation((path: string) => {
      if (path === `${accountApi}/permissions`) return Promise.resolve(view);
      if (path === '/admin/permissions/me') return Promise.resolve({
        ...permissionView, roles: [actorRole], permissions: [{ code: 'staff.accounts.write', allowed: true }],
      });
      return Promise.resolve({ ...account, roles: [targetRole], status: 'ACTIVE' });
    });
    await render(`${detailUrl}?tab=permissions`, actorRole);
    await vi.waitFor(() => expect(container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem thương hiệu"]')).toBeEnabled());
    const control = container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem vận đơn cần xử lý"]');
    if (allowed) expect(control).toBeEnabled();
    else expect(control).toBeNull();
  });

  it.each([
    ['ADMIN', 'STAFF', false],
    ['SUPER_ADMIN', 'STAFF', false],
    ['SUPER_ADMIN', 'ADMIN', true],
    ['SUPER_ADMIN', 'SUPER_ADMIN', true],
  ] as const)('F08 GLOBAL per-account override boundary (%s → %s)', async (actorRole, targetRole, allowed) => {
    const view: StaffPermissions = {
      ...permissionView,
      roles: [targetRole],
      permissions: [
        permissionView.permissions[0],
        { code: 'payment.refund.cases.read', allowed: false, source: 'DEFAULT_DENY', inheritedFrom: [], override: null, reviewRequired: false },
        { code: 'finance.read', allowed: false, source: 'DEFAULT_DENY', inheritedFrom: [], override: null, reviewRequired: false },
      ],
    };
    get.mockImplementation((path: string) => {
      if (path === `${accountApi}/permissions`) return Promise.resolve(view);
      if (path === '/admin/permissions/me') return Promise.resolve({
        ...permissionView, roles: [actorRole], permissions: [{ code: 'staff.accounts.write', allowed: true }],
      });
      return Promise.resolve({ ...account, roles: [targetRole], status: 'ACTIVE' });
    });
    await render(`${detailUrl}?tab=permissions`, actorRole);
    await vi.waitFor(() => expect(container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem thương hiệu"]')).toBeEnabled());
    const control = container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem yêu cầu hoàn tiền ngoài quy trình đổi trả"]');
    const finance = container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem báo cáo tài chính và chi tiết giao dịch"]');
    if (allowed) { expect(control).toBeEnabled(); expect(finance).toBeEnabled(); }
    else { expect(control).toBeNull(); expect(finance).toBeNull(); }
  });

  it('reviews server decisions before saving the override with the reviewed version and reason', async () => {
    simulatePermissionReads();
    const before = permissionView.permissions[0];
    const after = { ...before, source: 'ROLE', allowed: true, override: null };
    post.mockResolvedValue({ version: permissionView.version, before, after });
    put.mockResolvedValue({ ...permissionView, permissions: [after] });
    await render(`${detailUrl}?tab=permissions`, 'SUPER_ADMIN');
    await chooseInherit();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toHaveTextContent('Lưu thay đổi');
    await actUi(() => dialogButton('Xem trước ghi đè').click());
    expect(post).toHaveBeenCalledExactlyOnceWith(
      `${accountApi}/permissions/brand.read/override/preview`,
      {
        scope: permissionView.scope,
        mode: 'INHERIT',
        version: permissionView.version,
      },
    );
    expect(dialog).toHaveTextContent('Trước');
    expect(dialog).toHaveTextContent('Sau');
    expect(dialog).toHaveTextContent('Từ chối');
    expect(dialog).toHaveTextContent('Cho phép');
    await actUi(() => dialogButton('Lưu thay đổi').click());
    expect(dialog).toHaveTextContent('Nhập lý do.');
    expect(put).not.toHaveBeenCalled();
    await enterReason('  Restore role inheritance  ');
    await actUi(() => dialogButton('Lưu thay đổi').click());
    expect(put).toHaveBeenCalledExactlyOnceWith(`${accountApi}/permissions/brand.read/override`, {
      scope: permissionView.scope,
      mode: 'INHERIT',
      version: permissionView.version,
      reason: 'Restore role inheritance',
    });
  });

  it('blocks override saving when the server reports a stale draft during preview', async () => {
    simulatePermissionReads();
    post.mockRejectedValue(apiError('CONCURRENT_MODIFICATION', 'Stale permissions'));
    await render(`${detailUrl}?tab=permissions`, 'SUPER_ADMIN');
    await chooseInherit();
    await actUi(() => dialogButton('Xem trước ghi đè').click());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toHaveTextContent('Phân quyền đã thay đổi');
    expect(dialog).not.toHaveTextContent('Lưu thay đổi');
    expect(put).not.toHaveBeenCalled();
    await actUi(() => dialogButton('Tải lại quyền').click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('discards a role draft when the preview is based on a newer version', async () => {
    simulatePermissionReads();
    post.mockResolvedValue({ version: '2:8', changes: [], reviewRequired: [] });
    await render(`${detailUrl}?tab=permissions`, 'SUPER_ADMIN');
    const edit = await vi.waitFor(() => button('Sửa vai trò'));
    await actUi(() => edit.click());
    const role = document.querySelector<HTMLInputElement>('fieldset input[type="checkbox"]');
    expect(role).toBeChecked();
    await actUi(() => role?.click());
    await actUi(() => dialogButton('Xem trước thay đổi vai trò').click());

    expect(post).toHaveBeenCalledExactlyOnceWith(`${accountApi}/permissions/preview`, {
      roles: ['ADMIN'],
    });
    expect(document.querySelector('[role="dialog"]')).toHaveTextContent('Phân quyền đã thay đổi');
    expect(document.querySelector('textarea[name="reason"]')).toBeNull();
    expect(patch).not.toHaveBeenCalled();
    await actUi(() => dialogButton('Tải lại quyền').click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(get.mock.calls.filter(([path]) => path === `${accountApi}/permissions`)).toHaveLength(2);
  });

  it('finds the Vietnamese permission by name or original code and translates filter options', async () => {
    const audited = { ...permissionView.permissions[0], code: 'audit.read' };
    get.mockImplementation((path: string) => {
      if (path === `${accountApi}/permissions`) {
        return Promise.resolve({ ...permissionView, permissions: [...permissionView.permissions, audited] });
      }
      if (path === '/admin/permissions/me') return Promise.resolve({ ...permissionView, roles: ['ADMIN'] });
      return Promise.resolve(account);
    });
    await render(`${detailUrl}?tab=permissions`);
    const search = await vi.waitFor(() => {
      const input = container.querySelector<HTMLInputElement>('input[aria-label="Tìm theo tên hoặc mã quyền"]');
      if (!input) throw new Error('Missing permission search input');
      return input;
    });
    const permissionRows = () => [...container.querySelectorAll('th[scope="row"]')];
    expect(permissionRows()).toHaveLength(2);
    expect(container.querySelector('select[aria-label="Nhóm quyền"]')).toHaveTextContent('Quản trị');
    expect(container.querySelector('select[aria-label="Nguồn quyền"]')).toHaveTextContent('Ghi đè từ chối');
    const valueProperty = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    for (const term of ['nhật ký', 'nhat ky', 'audit.read']) {
      await actUi(() => {
        valueProperty?.set?.call(search, term);
        search.dispatchEvent(new Event('input', { bubbles: true }));
      });
      expect(permissionRows()).toHaveLength(1);
      expect(permissionRows()[0]).toHaveTextContent('Xem nhật ký thao tác');
      expect(permissionRows()[0]).toHaveTextContent('audit.read');
    }
  });

  it('renders server decisions on your own account without role or override editing', async () => {
    simulatePermissionReads();
    await render(`${detailUrl}?tab=permissions`, 'SUPER_ADMIN');
    await actUi(() => useAuthStore.setState({ user: { id: account.id, roles: ['SUPER_ADMIN'] } }));
    await vi.waitFor(() => expect(container).toHaveTextContent('Ghi đè từ chối'));
    expect(container).toHaveTextContent('Vai trò cấp quyền: Quản trị viên, Nhân viên');
    expect(container).not.toHaveTextContent('Sửa vai trò');
    expect(container.querySelector('select[aria-label="Thiết lập riêng cho quyền Xem thương hiệu"]')).toBeNull();
  });

  it.each(['ADMIN', 'SUPER_ADMIN'] as const)(
    'opens a direct URL for %s and shows all roles and the locked status',
    async (role) => {
      await render(detailUrl, role);
      await onceLoaded();
      expect(get.mock.calls.filter(([path]) => path !== '/admin/permissions/me' && path !== '/admin/shipment-exceptions/capabilities')).toEqual([[accountApi]]);
      const [profile, detail] = container.querySelectorAll('dl');
      expect(profile).toHaveTextContent(account.email);
      for (const label of ['Đã khóa', account.id]) {
        expect(detail).toHaveTextContent(label);
      }
      expect([...container.querySelectorAll('dl ul li')].map((role) => role.textContent)).toEqual([
        'Quản trị viên cấp cao',
        'Quản trị viên',
        'Nhân viên',
        'Khách hàng',
      ]);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(container.querySelector('a[href="/users"]')).toBeInTheDocument();
    },
  );

  it('opens the detail from the list and returns to the exact filtered URL', async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path === accountApi
          ? account
          : {
              items: [account],
              page: 2,
              size: 50,
              totalItems: 170,
              totalPages: 4,
              hasNext: true,
              hasPrevious: true,
            },
      ),
    );
    await render(routes.users.list + filterSearch);
    const detailLink = await vi.waitFor(() => {
      const link = container.querySelector<HTMLAnchorElement>(`a[href="${detailUrl}"]`);
      expect(link).not.toBeNull();
      return link;
    });
    await actUi(() => detailLink?.click());
    await onceLoaded();
    expect(window.location.pathname).toBe(detailUrl);
    const backLink = [...container.querySelectorAll('a')].find((link) =>
      link.textContent?.includes('Danh sách nhân viên'),
    );
    expect(backLink?.getAttribute('href')).toBe(routes.users.list + filterSearch);
    await actUi(() => backLink?.click());
    expect(window.location.pathname + window.location.search).toBe(
      routes.users.list + filterSearch,
    );
  });

  it.each([
    ['STAFF', '/403'],
    [null, '/login'],
  ] as const)(
    'rejects the direct URL for access level %s before issuing a Staff request',
    async (role, pathname) => {
      await render(detailUrl, role);
      expect(window.location.pathname).toBe(pathname);
      expect(get).not.toHaveBeenCalled();
      if (role === null)
        expect(new URLSearchParams(window.location.search).get('redirect')).toBe(detailUrl);
    },
  );

  it('shows not found for an invalid UUID without issuing a request', async () => {
    await render(routes.users.detail('invalid'));
    expect(container).toHaveTextContent('Không tìm thấy tài khoản nhân viên');
    expect(get.mock.calls.filter(([path]) => path !== '/admin/permissions/me' && path !== '/admin/shipment-exceptions/capabilities')).toHaveLength(0);
  });

  it('labels soft-delete separately, supports cancellation and disables self-delete', async () => {
    get.mockResolvedValue({
      items: [account],
      page: 0,
      size: 20,
      totalItems: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    });
    await render(routes.users.list, 'SUPER_ADMIN');
    const menuButton = await vi.waitFor(() => button('Thao tác nhân viên'));
    await actUi(() => menuButton.click());
    await actUi(() => button('Xóa mềm tài khoản').click());
    expect(document.querySelector('[role="dialog"]')).toHaveTextContent('Hồ sơ vẫn được giữ lại');
    await actUi(() => dialogButton('Hủy').click());
    expect(remove).not.toHaveBeenCalled();

    await actUi(() => {
      useAuthStore.setState({ user: { id: account.id, roles: ['SUPER_ADMIN'] } });
      menuButton.click();
    });
    expect(button('Xóa mềm tài khoản')).toBeDisabled();
    expect(document.body).not.toHaveTextContent('Mở khóa tài khoản');
  });

  it('requires a reason and sends it as the DELETE request body', async () => {
    get.mockResolvedValue({ items: [account], page: 0, size: 20, totalPages: 1, totalItems: 1 });
    await render(routes.users.list, 'SUPER_ADMIN');
    await actUi(() => button('Thao tác nhân viên').click());
    await actUi(() => button('Xóa mềm tài khoản').click());
    await actUi(() => dialogButton('Xóa mềm tài khoản').click());
    expect(document.querySelector('[role="dialog"]')).toHaveTextContent('Nhập lý do.');
    expect(remove).not.toHaveBeenCalled();
    await enterReason('  Approved departure  ');
    await actUi(() => dialogButton('Xóa mềm tài khoản').click());
    expect(remove).toHaveBeenCalledExactlyOnceWith(accountApi, {
      data: { reason: 'Approved departure' },
    });
  });

  it('patches Lock and Unlock with reasons and refreshes the detail status', async () => {
    let user = { ...account, roles: ['STAFF'], status: 'ACTIVE' as AdminUser['status'] };
    get.mockImplementation(() => Promise.resolve(user));
    patch.mockImplementation((_path: string, body: { status: AdminUser['status'] }) => {
      user = { ...user, status: body.status };
      return Promise.resolve(user);
    });
    await render(detailUrl);
    await actUi(() => button('Khóa tài khoản').click());
    await enterReason('Temporary security review');
    await actUi(() => dialogButton('Khóa tài khoản').click());
    await vi.waitFor(() => expect(button('Mở khóa tài khoản')).toBeTruthy());
    await actUi(() => button('Mở khóa tài khoản').click());
    await enterReason('Security review complete');
    await actUi(() => dialogButton('Mở khóa tài khoản').click());
    await vi.waitFor(() => expect(button('Khóa tài khoản')).toBeTruthy());
    expect(patch.mock.calls).toEqual([
      [accountApi, { status: 'LOCKED', reason: 'Temporary security review' }],
      [accountApi, { status: 'ACTIVE', reason: 'Security review complete' }],
    ]);
  });

  it('keeps the reason and displays server denial without closing the dialog', async () => {
    patch.mockRejectedValue(apiError('FORBIDDEN', 'Cannot remove the last active SUPER_ADMIN'));
    await render(detailUrl, 'SUPER_ADMIN');
    await actUi(() => button('Mở khóa tài khoản').click());
    await enterReason('Approved account change');
    await actUi(() => dialogButton('Mở khóa tài khoản').click());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toHaveTextContent('Phải có ít nhất một quản trị viên cấp cao đang hoạt động.');
    expect(dialog?.querySelector('textarea')).toHaveValue('Approved account change');
  });

  it('does not offer temporary status changes outside the actor delegation scope', async () => {
    await render(detailUrl);
    expect(document.querySelector('main')).not.toHaveTextContent('Mở khóa tài khoản');
    expect(patch).not.toHaveBeenCalled();
  });

  it.each([
    ['FORBIDDEN', 'Bạn không có quyền xem tài khoản này.'],
    ['USER_NOT_FOUND', 'Không tìm thấy tài khoản nhân viên'],
  ])('respects the server result %s', async (code, message) => {
    get.mockRejectedValue(apiError(code, 'Server rejected the request.'));
    await render(detailUrl);
    await vi.waitFor(() => expect(container).toHaveTextContent(message));
    expect(container).not.toHaveTextContent(account.email);
    expect(container).not.toHaveTextContent('Sửa hồ sơ');
    expect(container).not.toHaveTextContent('Thử lại');
  });

  it('retries a transient detail failure', async () => {
    let detailAttempts = 0;
    get.mockImplementation((path: string) => path === accountApi
      ? (++detailAttempts === 1 ? Promise.reject(new Error('Connection failed')) : Promise.resolve(account))
      : Promise.resolve({ active: true, permissions: [] }));
    await render(detailUrl);
    await vi.waitFor(() => expect(container).toHaveTextContent('Không tải được hồ sơ nhân viên.'));
    await actUi(() => button('Thử lại').click());
    await onceLoaded();
    expect(get.mock.calls.filter(([path]) => path !== '/admin/permissions/me' && path !== '/admin/shipment-exceptions/capabilities')).toHaveLength(2);
  });

  it('sends only edited profile fields and reloads detail after save', async () => {
    const updated = { ...account, firstName: 'Mai' };
    let detailAttempts = 0;
    get.mockImplementation((path: string) => Promise.resolve(path === accountApi
      ? (++detailAttempts === 1 ? account : updated) : { active: true, permissions: [] }));
    patch.mockResolvedValue(updated);
    await render(detailUrl);
    await onceLoaded();
    await actUi(() => button('Sửa hồ sơ').click());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toHaveTextContent('Sửa hồ sơ nhân viên');
    expect(dialog).not.toHaveTextContent('Vai trò');
    expect(dialog).not.toHaveTextContent('Trạng thái');
    expect(button('Lưu thay đổi')).toBeDisabled();

    await editInput('firstName', 'Mai');
    await actUi(() => button('Lưu thay đổi').click());
    await vi.waitFor(() => expect(container.querySelector('h1')).toHaveTextContent('Mai Nguyen'));
    expect(patch).toHaveBeenCalledExactlyOnceWith(accountApi, { firstName: 'Mai' });
    expect(get.mock.calls.filter(([path]) => path !== '/admin/permissions/me' && path !== '/admin/shipment-exceptions/capabilities')).toHaveLength(2);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps a failed profile save open and shows the field error from the server', async () => {
    patch.mockRejectedValue(apiError('PHONE_ALREADY_EXISTS', 'This phone is already in use.'));
    await render(detailUrl);
    await onceLoaded();
    await actUi(() => button('Sửa hồ sơ').click());
    await editInput('phoneNumber', '0987654321');
    await actUi(() => button('Lưu thay đổi').click());
    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).toHaveTextContent(
        'Số điện thoại đã được sử dụng.',
      ),
    );
    expect(patch).toHaveBeenCalledExactlyOnceWith(accountApi, { phoneNumber: '0987654321' });
    expect(get.mock.calls.filter(([path]) => path !== '/admin/permissions/me' && path !== '/admin/shipment-exceptions/capabilities')).toHaveLength(1);
  });
});
