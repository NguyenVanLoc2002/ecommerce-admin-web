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
import type { AdminUser } from '../types/user.types';

const { get, patch, remove, confirm } = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock('@/shared/lib/axios', () => ({
  apiClient: { get, patch, delete: remove },
}));
vi.mock('@/shared/hooks/useConfirmDialog', () => ({ useConfirmDialog: () => ({ confirm }) }));
vi.mock('@/features/dashboard', () => ({ DashboardPage: () => null }));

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
    confirm.mockReset().mockResolvedValue(false);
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

  it.each(['ADMIN', 'SUPER_ADMIN'] as const)(
    'opens a direct URL for %s and shows all roles and the locked status',
    async (role) => {
      await render(detailUrl, role);
      await onceLoaded();
      expect(get).toHaveBeenCalledExactlyOnceWith(accountApi);
      const detail = container.querySelector('dl');
      for (const label of ['Locked', account.email, account.id]) {
        expect(detail).toHaveTextContent(label);
      }
      expect([...container.querySelectorAll('dl ul li')].map((role) => role.textContent)).toEqual([
        'Super Admin',
        'Admin',
        'Staff',
        'Customer',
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
      link.textContent?.includes('Back to Staff'),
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
    expect(container).toHaveTextContent('Staff account not found');
    expect(get).not.toHaveBeenCalled();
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
    await render(routes.users.list);
    const menuButton = await vi.waitFor(() => button('Row actions'));
    await actUi(() => menuButton.click());
    await actUi(() => button('Soft-delete account').click());
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Soft-delete staff account?',
        confirmLabel: 'Soft-delete account',
      }),
    );
    expect(remove).not.toHaveBeenCalled();

    await actUi(() => {
      useAuthStore.setState({ user: { id: account.id, roles: ['ADMIN'] } });
      menuButton.click();
    });
    expect(button('Soft-delete account')).toBeDisabled();
  });

  it.each([
    ['FORBIDDEN', 'You do not have permission to view this staff account.'],
    ['USER_NOT_FOUND', 'Staff account not found'],
  ])('respects the server result %s', async (code, message) => {
    get.mockRejectedValue(apiError(code, 'Server rejected the request.'));
    await render(detailUrl);
    await vi.waitFor(() => expect(container).toHaveTextContent(message));
    expect(container).not.toHaveTextContent(account.email);
    expect(container).not.toHaveTextContent('Edit profile');
    expect(container).not.toHaveTextContent('Retry');
  });

  it('retries a transient detail failure', async () => {
    get.mockRejectedValueOnce(new Error('Connection failed'));
    await render(detailUrl);
    await vi.waitFor(() => expect(container).toHaveTextContent('Unable to load staff details.'));
    await actUi(() => button('Retry').click());
    await onceLoaded();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('sends only edited profile fields and reloads detail after save', async () => {
    const updated = { ...account, firstName: 'Mai' };
    get.mockResolvedValueOnce(account).mockResolvedValue(updated);
    patch.mockResolvedValue(updated);
    await render(detailUrl);
    await onceLoaded();
    await actUi(() => button('Edit profile').click());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toHaveTextContent('Edit staff profile');
    expect(dialog).not.toHaveTextContent('Roles');
    expect(dialog).not.toHaveTextContent('Status');
    expect(button('Save changes')).toBeDisabled();

    await editInput('firstName', 'Mai');
    await actUi(() => button('Save changes').click());
    await vi.waitFor(() => expect(container.querySelector('h1')).toHaveTextContent('Mai Nguyen'));
    expect(patch).toHaveBeenCalledExactlyOnceWith(accountApi, { firstName: 'Mai' });
    expect(get).toHaveBeenCalledTimes(2);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps a failed profile save open and shows the field error from the server', async () => {
    patch.mockRejectedValue(apiError('PHONE_ALREADY_EXISTS', 'This phone is already in use.'));
    await render(detailUrl);
    await onceLoaded();
    await actUi(() => button('Edit profile').click());
    await editInput('phoneNumber', '0987654321');
    await actUi(() => button('Save changes').click());
    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).toHaveTextContent(
        'This phone is already in use.',
      ),
    );
    expect(patch).toHaveBeenCalledExactlyOnceWith(accountApi, { phoneNumber: '0987654321' });
    expect(get).toHaveBeenCalledTimes(1);
  });
});
