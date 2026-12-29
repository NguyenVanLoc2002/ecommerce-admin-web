import { webcrypto } from 'node:crypto';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Router } from '@/app/Router';
import { routes } from '@/constants/routes';
import { queryKeys } from '@/constants/queryKeys';
import { staffPermissionService } from '@/features/users/services/staffPermissionService';
import { GLOBAL_SCOPE } from '@/features/users/types/staffPermission.types';
import { ConfirmDialogProvider } from '@/shared/components/ui/ConfirmDialog';
import { apiClient } from '@/shared/lib/axios';
import { useUiStore } from '@/shared/stores/uiStore';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError, type PaginatedResponse } from '@/shared/types/api.types';
import { formatMoney } from '@/shared/utils/formatMoney';
import type {
  AdminCustomer,
  CustomerAddress,
  CustomerPurchaseSummary,
} from '../types/customer.types';
import type {
  CustomerSegmentPage,
  OfferUsageReport,
  RepeatPurchaseReport,
} from '../types/customerAnalytics.types';
import type { MembershipAdjustment, MembershipLedgerEntry } from '../types/membership.types';

vi.mock('@/features/dashboard', () => ({ DashboardPage: () => null }));

vi.mock('@/shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: React.PropsWithChildren) => <main>{children}</main>,
}));

const A = '63000000-0000-4000-8000-000000000001';
const B = '63000000-0000-4000-8000-000000000002';
const U_A = '63000000-0000-4000-8000-000000000011';
const U_B = '63000000-0000-4000-8000-000000000012';
const ORDER_A = '63000000-0000-4000-8000-000000000101';
const ORDER_B = '63000000-0000-4000-8000-000000000103';
const DATE = '2026-01-20';
const timestamp = '2026-01-20T10:00:00';

const profileA: AdminCustomer = {
  id: A,
  userId: U_A,
  email: 'same-a@example.test',
  firstName: 'Same',
  lastName: 'Name',
  phoneNumber: null,
  status: 'ACTIVE',
  writeVersion: '0:0',
  gender: null,
  birthDate: null,
  avatarUrl: null,
  loyaltyPoints: 42,
  createdAt: timestamp,
  updatedAt: timestamp,
};

const profileB = { ...profileA, id: B, userId: U_B, email: 'same-b@example.test' };

const savedAddress: CustomerAddress = {
  id: 'address-a',
  receiverName: 'Recipient A',
  phoneNumber: '0900000001',
  streetAddress: '99 Current Street',
  city: 'Test City',
  addressType: 'SHIPPING',
  isDefault: true,
  default: true,
  fullAddress: '99 Current Street, Test City',
  createdAt: timestamp,
};

const summary: CustomerPurchaseSummary = {
  customerId: A,
  period: { type: 'LIFETIME', asOf: '2026-02-20T10:00:00+07:00', timeZone: 'Asia/Ho_Chi_Minh' },
  currency: 'VND',
  ordersCreated: 7,
  successfulPurchases: 2,
  lastPurchaseAt: '2026-02-10T12:00:00+07:00',
  netCollected: 350_000,
  reconciliation: {
    status: 'PENDING',
    ordersAwaitingCodCollection: 2,
    codAwaitingCollectionAmount: 100_000,
    pendingRefundAmount: 22_000,
    cancelledUnrefundedAmount: 50_000,
    unverifiedOrderCount: 1,
  },
};

function pageOf<T>(
  items: T[],
  page = 0,
  totalPages = 1,
  totalItems = items.length,
): PaginatedResponse<T> {
  return {
    items,
    totalItems,
    totalPages,
    page,
    size: 20,
    hasNext: page < totalPages - 1,
    hasPrevious: page > 0,
  };
}

function fail(code: string) {
  return new AppError({ success: false, code, message: code, path: '', timestamp });
}

async function dispatch(callback: () => void) {
  await act(() => {
    callback();
    return Promise.resolve();
  });
}

describe('Customer routes', () => {
  let container: HTMLDivElement;
  let root: Root;
  let client: QueryClient;
  let get: typeof apiClient.get;
  let getCalls: MockInstance<typeof apiClient.get>;
  let allowedGrants: Set<string>;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    useAuthStore.setState({
      accessToken: 'test', role: 'STAFF', user: { id: U_A, roles: ['STAFF'] }, isAuthResolved: true,
    });
    allowedGrants = new Set(['customer.read', 'customer.write', 'customer.address.read', 'order.read', 'shipment.read']);
    vi.spyOn(staffPermissionService, 'getOwn').mockImplementation(() => Promise.resolve({
      userId: U_A,
      active: true,
      roles: [useAuthStore.getState().role ?? 'STAFF'],
      scope: GLOBAL_SCOPE,
      version: 'fixture',
      permissions: [...allowedGrants].map((code) => ({
        code, allowed: true, source: 'ROLE', inheritedFrom: [], override: null, reviewRequired: false,
      })),
    }));
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    getCalls = vi.spyOn(apiClient, 'get');
    get = <T,>(path: string, config?: Parameters<typeof apiClient.get>[1]) => {
      let result: unknown;
      if (path === '/admin/customers') result = pageOf([profileA, profileB]);
      else if (path === '/admin/customers/' + A) result = profileA;
      else if (path === '/admin/customers/' + B) result = profileB;
      else if (path === `/admin/customers/${A}/addresses`) result = [savedAddress];
      else if (path === `/admin/customers/${B}/addresses`) result = [];
      else if (path === `/admin/customers/${A}/summary`) result = summary;
      else if (path === '/admin/orders') {
        const params: unknown = config?.params;
        if (
          typeof params !== 'object' ||
          !params ||
          !('customerId' in params) ||
          !('page' in params)
        ) {
          throw new Error('Missing customer orders params');
        }
        const { customerId, page } = params;
        if (typeof page !== 'number') throw new Error('Invalid page');
        if (customerId !== A && customerId !== B) throw new Error('Unexpected customer filter');
        const row = {
          id: customerId === A ? ORDER_A : ORDER_B,
          orderCode: customerId === A ? 'ALPHA' : 'BETA',
          customerId,
          createdAt: timestamp,
          totalAmount: 100000,
          status: 'CONFIRMED',
          paymentStatus: customerId === A ? 'PARTIALLY_REFUNDED' : 'PENDING',
        };
        result = pageOf([row], page, customerId === A ? 2 : 1, customerId === A ? 21 : 1);
      } else throw new Error('Unexpected endpoint ' + path);
      return Promise.resolve(result as T);
    };
    getCalls.mockImplementation(get);
  });

  afterEach(async () => {
    await dispatch(() => root.unmount());
    client.clear();
    container.remove();
    useAuthStore.getState().clear();
    vi.restoreAllMocks();
  });

  function renderApp() {
    return (
      <QueryClientProvider client={client}>
        <ConfirmDialogProvider>
          <Router />
        </ConfirmDialogProvider>
      </QueryClientProvider>
    );
  }

  async function open(path: string) {
    window.history.replaceState(null, '', path);
    await dispatch(() => root.render(renderApp()));
  }

  function link(text: string) {
    return [...container.querySelectorAll('a')].find((item) => item.textContent?.trim() === text);
  }

  function button(text: string) {
    return [...document.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === text,
    );
  }

  async function click(element: HTMLElement | undefined | null) {
    expect(element).toBeTruthy();
    await dispatch(() => element?.click());
  }

  async function check(assertion: () => void) {
    await vi.waitFor(
      async () => {
        await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
        assertion();
      },
      { interval: 10 },
    );
  }

  async function enter(input: HTMLInputElement | HTMLSelectElement | null, value: string) {
    expect(input).toBeTruthy();
    if (!input) return;
    await dispatch(() => {
      input.value = value;
      Simulate.change(input);
    });
  }

  it('returns from a segmented customer to the same server page and report period', async () => {
    // Load the lazy route module before starting the wait for server results.
    await import('../pages/CustomerSegmentsPage');
    const metadata = {
      calculatedAt: '2026-11-01T10:00:00+07:00',
      currency: 'VND',
      policyVersion: 'v1',
      timeZone: 'Asia/Ho_Chi_Minh',
    } as const;
    const segmentPage: CustomerSegmentPage = {
      metadata,
      windowStart: '2026-05-04T00:00:00+07:00',
      thresholds: {
        newCustomerDays: 30,
        activeDays: 90,
        purchaseWindowDays: 180,
        frequentPurchases: 3,
        highValueVnd: 3000000,
      },
      customers: pageOf(
        [
          {
            customerId: A,
            segment: 'FREQUENT',
            reason: 'FREQUENCY_AND_RECENCY_MET',
            labels: ['HIGH_VALUE'],
            dataStatus: 'PENDING_RECONCILIATION',
            successfulPurchasesLifetime: 3,
            lastPurchaseAt: metadata.calculatedAt,
            daysSinceLastPurchase: 0,
            netCollectedLifetime: 3000000,
            successfulPurchasesInWindow: 3,
            netCollectedInWindow: 3000000,
          },
        ],
        1,
        2,
        21,
      ),
    };
    const zero = {
      ratePercent: 0,
      numerator: 0,
      denominator: 1,
      observing: 0,
      dataStatus: 'COMPLETE',
    } as const;
    const report: RepeatPurchaseReport = {
      metadata,
      period: { type: 'QUARTER', from: '2026-04-01', to: '2026-07-01' },
      observationDays: 90,
      total: zero,
      cohorts: [
        { month: '2026-04', result: zero },
        {
          month: '2026-06',
          result: {
            ...zero,
            ratePercent: null,
            denominator: 0,
            observing: 1,
            dataStatus: 'OBSERVATION_IN_PROGRESS',
          },
        },
      ],
    };
    const offerReport: OfferUsageReport = {
      metadata,
      programId: A,
      observationDays: 30,
      dataStatus: 'COMPLETE',
      numerator: 0,
      denominator: 1,
      ratePercent: 0,
    };
    const offerPath = '/admin/customers/analytics/offer-usage';
    const offerParams = () =>
      getCalls.mock.calls
        .filter(([path]) => path === offerPath)
        .map(([, config]) => config?.params as unknown);

    getCalls.mockImplementation(
      <T,>(path: string, config?: Parameters<typeof apiClient.get>[1]) => {
        if (path === offerPath) return Promise.resolve(offerReport as T);
        if (path === '/admin/customers/analytics/segments')
          return Promise.resolve(segmentPage as T);
        if (path === '/admin/customers/analytics/repeat-purchases')
          return Promise.resolve(report as T);
        return get<T>(path, config);
      },
    );
    const search =
      '?segment=FREQUENT&page=1&cohort.period=QUARTER&cohort.from=2026-04-01' +
      '&programId=' +
      A +
      '&scope=COHORT';
    await open(routes.customers.segments + search);
    await check(() => expect(link(A)?.getAttribute('href')).toBe(routes.customers.detail(A)));
    expect(container.textContent).toContain(
      'Đạt ngưỡng số đơn và thời gian mua gần nhất.',
    );
    const cohortRows = [
      ...container.querySelectorAll<HTMLTableRowElement>(
        '[aria-label="Kết quả mua lại"] tbody tr',
      ),
    ];
    expect(cohortRows[1]?.cells[1].textContent).toBe('0%');
    expect(cohortRows[2]?.cells[1].textContent).toBe('Chưa có dữ liệu');
    expect(offerParams()).toContainEqual({ programId: A, period: 'QUARTER', from: '2026-04-01' });
    await click(link(A));
    await check(() => expect(window.location.pathname).toBe(routes.customers.detail(A)));
    expect(link('Về phân khúc khách hàng')?.getAttribute('href')).toBe(
      routes.customers.segments + search,
    );
    await click(link('Về phân khúc khách hàng'));
    await check(() => expect(link(A)).toBeDefined());
    expect(window.location.search).toBe(search);
    expect(container.querySelector<HTMLSelectElement>('select[name="scope"]')?.value).toBe(
      'COHORT',
    );

    await enter(container.querySelector('select[name="scope"]'), 'PROGRAM');
    await click(button('Tra cứu chương trình'));
    await check(() => expect(offerParams()).toContainEqual({ programId: A }));
    expect(new URLSearchParams(window.location.search).get('page')).toBe('1');
    expect(new URLSearchParams(window.location.search).get('cohort.period')).toBe('QUARTER');
  });

  it('hides analytics results when any endpoint denies customer read', async () => {
    getCalls.mockRejectedValue(fail('FORBIDDEN'));
    await open(routes.customers.segments);
    await check(() =>
      expect(container.textContent).toContain(
        'Bạn không có quyền xem phân tích khách hàng.',
      ),
    );
    expect(container.querySelector('[aria-label="Bộ lọc phân khúc"]')).toBeNull();
    expect(button('Thử lại')).toBeUndefined();
  });

  it('keeps the legacy points balance when the membership ledger is unavailable', async () => {
    getCalls.mockImplementation((path, config) =>
      path === `/admin/customers/${A}/membership/ledger`
        ? Promise.reject(fail('NOT_FOUND'))
        : get(path, config),
    );
    await open(routes.customers.detail(A) + '?tab=membership');
    await check(() => expect(container.textContent).toContain('Sổ điểm chưa khả dụng'));
    expect(container.textContent).toContain('Điểm khả dụng42');
    expect(container.textContent).toContain('Chỉ có số dư điểm từ hệ thống cũ.');
    expect(container.textContent).not.toContain('Đã đạt hạng cao nhất');
    expect(button('Đề nghị điều chỉnh')).toBeUndefined();
  });

  it('renders server tier and history snapshots, preserves filters, and loads source details on demand', async () => {
    const historyPath = `/admin/customers/${A}/membership/ledger`;
    const redemptionId = '71000000-0000-4000-8000-000000000303';
    const orderEntry: MembershipLedgerEntry = {
      id: 1,
      type: 'REFUND_SETTLED',
      sourceRef: 'refund',
      policyVersion: 'v1',
      orderId: ORDER_A,
      redemptionId: null,
      originalDebitId: null,
      documentType: null,
      documentRef: null,
      availableDelta: -20,
      qualifyingDelta: -20,
      recoveryDelta: 0,
      availableBefore: null,
      availableAfter: null,
      tierBefore: 'SILVER',
      tierAfter: 'BRONZE',
      actor: 'system',
      reason: null,
      occurredAt: '2026-01-20T18:30:00Z',
    };
    const giftEntry: MembershipLedgerEntry = {
      ...orderEntry,
      id: 2,
      type: 'REDEMPTION_REVERSAL',
      orderId: null,
      redemptionId,
      availableDelta: 80,
      qualifyingDelta: 0,
      availableBefore: 0,
      availableAfter: 80,
      documentRef: 'GIFT-71',
      reason: 'Verified cancellation',
    };
    const profile = {
      ...profileA,
      membership: {
        availablePoints: 3,
        qualifyingPoints: 3000,
        tier: 'DIAMOND',
        nextTier: null,
        pointsToNextTier: 0,
        progressPercent: 100,
      },
    } satisfies AdminCustomer;
    getCalls.mockImplementation(
      <T,>(path: string, config?: Parameters<typeof apiClient.get>[1]) => {
        if (path === `/admin/customers/${A}`) return Promise.resolve(profile as T);
        if (path === historyPath) {
          const params: unknown = config?.params;
          const page =
            params && typeof params === 'object' && 'page' in params ? Number(params.page) : 0;
          return Promise.resolve(pageOf(page === 0 ? [orderEntry] : [giftEntry], page, 2, 21) as T);
        }
        if (path === `/admin/loyalty/redemptions/${redemptionId}`) {
          return Promise.resolve({
            redemptionId,
            customerId: A,
            rewardName: 'Sample reward',
            points: 80,
            status: 'CANCELLED',
            acceptedAt: orderEntry.occurredAt,
          } as T);
        }
        return get(path, config);
      },
    );
    await open(routes.customers.detail(A) + '?tab=membership');
    await check(() => expect(container.textContent).toContain('Đã đạt hạng cao nhất'));
    await check(() => expect(container.textContent).toContain('Hoàn tiền đơn hàng'));
    expect(container.textContent).toContain('Kim cương');
    expect(container.textContent).toContain('Sau Chưa có dữ liệu');
    expect(container.textContent).toContain('Bạc → Đồng');
    expect(link('Xem đơn')?.getAttribute('href')).toBe(routes.orders.detail(ORDER_A));
    allowedGrants.delete('order.read');
    await act(() => client.invalidateQueries({ queryKey: queryKeys.users.sessionPermissions(U_A) }));
    await check(() => expect(link('Xem đơn')).toBeUndefined());
    expect(container.textContent).toContain('Hoàn tiền đơn hàng');
    expect(getCalls.mock.calls.some(([path]) => path.startsWith('/admin/orders'))).toBe(false);
    expect(button('Đề nghị điều chỉnh')).toBeUndefined();

    await click(button('Lọc sổ điểm'));
    await enter(document.querySelector('[role=dialog] input[type=date]'), '2026-01-21');
    await enter(document.querySelectorAll<HTMLInputElement>('[role=dialog] input[type=date]')[1], '2026-01-21');
    await enter(document.querySelector('[role=dialog] input[name=documentRef]'), 'GIFT-71');
    await click(button('Tìm'));
    await click(button('Xem kết quả'));
    await check(() =>
      expect(getCalls).toHaveBeenCalledWith(
        historyPath,
        expect.objectContaining({
          params: {
            page: 0,
            size: 20,
            from: '2026-01-20T17:00:00.000Z',
            to: '2026-01-21T17:00:00.000Z',
            documentRef: 'GIFT-71',
          },
        }),
      ),
    );
    await check(() => expect(container.querySelector('[aria-label="Trang sau"]')).toBeTruthy());
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Trang sau"]'));
    await check(() => expect(container.textContent).toContain('Sau 80'));
    expect(container.textContent).toContain('Trước 0');
    expect(getCalls.mock.calls.some(([path]) => path.startsWith('/admin/loyalty/'))).toBe(false);
    await click(link('Xem lượt đổi'));
    await check(() =>
      expect(document.querySelector('[role=dialog]')?.textContent).toContain('Sample reward'),
    );
    await click(document.querySelector<HTMLButtonElement>('[role=dialog] [aria-label=Đóng]'));
    expect(window.location.search).toContain('ledger.documentRef=GIFT-71');
  });

  it('uses the effective actor after refresh and reuses the adjustment key after an unconfirmed response', async () => {
    // A cookie refresh may reconstruct email/role but no ID from the token.
    useAuthStore.setState({ role: 'ADMIN', user: { email: 'admin@example.test', roles: ['ADMIN'] } });
    vi.stubGlobal('crypto', webcrypto);
    Object.defineProperty(navigator, 'locks', { configurable: true, value: {
      request: (_key: string, _options: unknown, callback: (lock: object) => unknown) => Promise.resolve(callback({})),
    } });
    localStorage.clear();
    const path = `/admin/customers/${A}/membership/adjustments`;
    const payload = {
      availableDelta: 12,
      qualifyingDelta: 0,
      reason: 'Verified invoice',
      documentRef: 'DOC-71',
    };
    const result: MembershipAdjustment = {
      ...payload,
      id: 'request-71',
      customerId: A,
      requestedBy: U_A,
      status: 'PENDING',
    };
    const post = vi.spyOn(apiClient, 'post');
    post.mockRejectedValueOnce(new Error('Network timeout')).mockResolvedValueOnce(result);
    getCalls.mockImplementation(
      <T,>(endpoint: string, config?: Parameters<typeof apiClient.get>[1]) =>
        endpoint === path || endpoint === `/admin/customers/${A}/membership/ledger`
          ? Promise.resolve(pageOf([]) as T)
          : get<T>(endpoint, config),
    );
    await open(routes.customers.detail(A) + '?tab=membership');
    await check(() => expect(container.textContent).toContain('Chưa có giao dịch điểm'));
    expect(link('Lượt đổi của khách')).toBeUndefined();
    await check(() => expect(button('Đề nghị điều chỉnh')).toBeTruthy());
    await click(button('Đề nghị điều chỉnh'));
    await click(button('Xem lại'));
    await check(() => expect(document.body.textContent).toContain('Nhập lý do.'));
    expect(post).not.toHaveBeenCalled();
    await enter(document.querySelector('input[name=availableDelta]'), '12');
    await dispatch(() => {
      const reason = document.querySelector<HTMLTextAreaElement>('textarea[name=reason]')!;
      reason.value = 'Verified invoice';
      Simulate.change(reason);
    });
    await enter(document.querySelector('[role=dialog] input[name=documentRef]'), 'DOC-71');
    await click(button('Xem lại'));
    await check(() => expect(document.body.textContent).toContain('Xác nhận gửi đề nghị'));
    expect(post).not.toHaveBeenCalled();
    expect(document.querySelector('[role=dialog]')?.textContent).toContain('54');
    await click(button('Xác nhận gửi'));
    await check(() => expect(document.body.textContent).toContain('Chưa xác nhận được kết quả.'));
    await click(button('Xác nhận gửi'));
    await check(() => expect(container.textContent).toContain('Đã gửi đề nghị. Chưa thay đổi số dư.'));
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0].slice(0, 2)).toEqual([path, payload]);
    expect(post.mock.calls[0][2]?.headers?.['Idempotency-Key']).toMatch(/^[a-f0-9-]{36}$/);
    expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);
    Reflect.deleteProperty(navigator, 'locks');
    vi.unstubAllGlobals();
  });

  it('loads scoped profile context and renders lifetime API totals independently of order pages', async () => {
    await open(routes.customers.detail(A));
    await check(() => expect(link('#ALPHA')).toBeTruthy());
    expect(getCalls.mock.calls.map(([path]) => path)).toEqual([`/admin/customers/${A}`, '/admin/orders']);
    expect(getCalls.mock.lastCall).toEqual([
      '/admin/orders', { params: { customerId: A, page: 0, size: 1, sort: 'createdAt,desc' } },
    ]);

    await click(link('Đơn hàng'));
    await check(() => expect(container.textContent).toContain('Đã hoàn một phần'));
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Trang sau"]'));
    await check(() =>
      expect(getCalls).toHaveBeenLastCalledWith('/admin/orders', {
        params: { customerId: A, page: 1, size: 20, sort: 'createdAt,desc' },
      }),
    );
    await click(link('Tổng quan'));
    const panel = () => container.querySelector<HTMLElement>('[aria-label="Tổng quan mua hàng"]');
    await check(() => expect(panel()).toBeTruthy());
    expect(window.location.search).toContain('tab=summary');
    expect(panel()?.textContent).toContain('Trọn đời · VND');
    expect(panel()?.textContent).toContain('Asia/Ho_Chi_Minh');
    expect(
      panel()?.querySelector(`time[datetime="${summary.lastPurchaseAt}"]`)?.textContent,
    ).toContain('12:00');
    expect([...panel()!.querySelectorAll('dd')].map((item) => item.textContent)).toEqual([
      '7',
      '2',
      formatMoney(350_000),
      expect.stringContaining('10/02/2026'),
      '2',
      formatMoney(100_000),
      formatMoney(22_000),
      formatMoney(50_000),
      '1',
    ]);
    expect(getCalls.mock.calls.map(([path]) => path)).toEqual([
      `/admin/customers/${A}`,
      '/admin/orders',
      '/admin/orders',
      '/admin/orders',
      `/admin/customers/${A}/summary`,
    ]);
  });

  it('keeps saved addresses in their own tab and retries transient errors there', async () => {
    const path = `/admin/customers/${A}/addresses`;
    getCalls.mockImplementation((url, config) =>
      url === path ? Promise.reject(fail('SERVICE_UNAVAILABLE')) : get(url, config),
    );
    await open(routes.customers.detail(A) + '?tab=addresses');
    await check(() => expect(container.textContent).toContain('Không tải được địa chỉ đã lưu.'));
    getCalls.mockImplementation(get);
    await click(button('Thử lại'));
    await check(() => expect(container.textContent).toContain(savedAddress.fullAddress));
    expect(container.textContent).toContain('Mặc định');
    expect(container.textContent).toContain('Địa chỉ của đơn cũ được lưu lúc đặt hàng');
    expect(getCalls.mock.calls.map(([url]) => url)).toEqual([`/admin/customers/${A}`, path, path]);
  });

  it('shows the address loading and empty states while keeping the profile available', async () => {
    let resolveAddresses: (addresses: CustomerAddress[]) => void = () => undefined;
    const pending = new Promise<CustomerAddress[]>((resolve) => {
      resolveAddresses = resolve;
    });
    getCalls.mockImplementation(<T,>(path: string, config?: Parameters<typeof apiClient.get>[1]) =>
      path === `/admin/customers/${B}/addresses` ? (pending as Promise<T>) : get(path, config),
    );
    await open(routes.customers.detail(B) + '?tab=addresses');
    await check(() =>
      expect(container.querySelector('[aria-label="Đang tải địa chỉ đã lưu"]')).toBeTruthy(),
    );
    expect(container.querySelector('h1')?.textContent).toBe('Same Name');
    await dispatch(() => resolveAddresses([]));
    await check(() => expect(container.textContent).toContain('Chưa có địa chỉ đã lưu'));
  });

  it('cancels an address read when leaving the tab and honors a summary permission denial', async () => {
    let addressSignal: AbortSignal | undefined;
    getCalls.mockImplementation(
      <T,>(path: string, config?: Parameters<typeof apiClient.get>[1]) => {
        if (path === `/admin/customers/${A}/addresses`) {
          if (config?.signal instanceof AbortSignal) addressSignal = config.signal;
          return new Promise<T>(() => undefined);
        }
        if (path === `/admin/customers/${A}/summary`) return Promise.reject(fail('FORBIDDEN'));
        return get(path, config);
      },
    );
    await open(routes.customers.detail(A) + '?tab=addresses');
    await check(() => expect(addressSignal?.aborted).toBe(false));
    await click(link('Tổng quan'));
    await check(() =>
      expect(container.textContent).toContain(
        'Bạn không có quyền xem tổng quan mua hàng.',
      ),
    );
    expect(addressSignal?.aborted).toBe(true);
    expect(button('Thử lại')).toBeUndefined();
  });

  it('renders zero totals and no last purchase for a clear summary', async () => {
    const empty: CustomerPurchaseSummary = {
      ...summary,
      customerId: B,
      ordersCreated: 0,
      successfulPurchases: 0,
      netCollected: 0,
      lastPurchaseAt: null,
      reconciliation: {
        status: 'CLEAR',
        ordersAwaitingCodCollection: 0,
        codAwaitingCollectionAmount: 0,
        pendingRefundAmount: 0,
        cancelledUnrefundedAmount: 0,
        unverifiedOrderCount: 0,
      },
    };
    getCalls.mockImplementation(<T,>(path: string, config?: Parameters<typeof apiClient.get>[1]) =>
      path === `/admin/customers/${B}/summary` ? Promise.resolve(empty as T) : get(path, config),
    );
    await open(routes.customers.detail(B) + '?tab=summary');
    await check(() => expect(container.textContent).toContain('Chưa có giao dịch thành công'));
    expect(container.textContent).toContain(formatMoney(0));
    expect(container.textContent).not.toContain('Chờ đối soát');
    expect(getCalls.mock.calls.map(([path]) => path)).toEqual([
      `/admin/customers/${B}`,
      `/admin/customers/${B}/summary`,
    ]);
  });

  it('opens one of two same-name links and keeps the original list query through tab filters and Back', async () => {
    const list = '/customers?keyword=Same&status=ACTIVE&page=2&size=20';
    await open(list);
    await check(() =>
      expect(container.querySelectorAll('tbody a[href^="/customers/"]')).toHaveLength(2),
    );
    const links = [
      ...container.querySelectorAll<HTMLAnchorElement>('tbody a[href^="/customers/"]'),
    ];
    expect(links.map((item) => [item.textContent, item.getAttribute('href')])).toEqual([
      ['Same Name', routes.customers.detail(A)],
      ['Same Name', routes.customers.detail(B)],
    ]);
    await click(links[0]);
    await check(() => expect(container.textContent).toContain(profileA.email));
    expect(window.location.pathname).toBe(routes.customers.detail(A));
    expect(button('Sửa hồ sơ')?.disabled).toBe(true);
    await check(() => expect(getCalls.mock.calls.filter(([path]) => path === '/admin/orders')).toHaveLength(1));
    await click(link('Đơn hàng'));
    await check(() =>
      expect(link('#ALPHA')?.getAttribute('href')).toBe(routes.orders.detail(ORDER_A)),
    );
    expect(getCalls.mock.calls.filter(([path]) => path === '/admin/orders')).toHaveLength(2);
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Trang sau"]'));
    await check(() =>
      expect(getCalls.mock.lastCall).toEqual([
        '/admin/orders',
        { params: { customerId: A, page: 1, size: 20, sort: 'createdAt,desc' } },
      ]),
    );
    await enter(container.querySelector('input[type="search"]'), 'ALPHA');
    await enter(container.querySelector('select'), 'CONFIRMED');
    const dateFields = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    await enter(dateFields[0], DATE);
    await enter(dateFields[1], DATE);
    const dateFrom = new Date(DATE + 'T00:00').toISOString().slice(0, 19);
    const dateTo = new Date(DATE + 'T23:59:59.999').toISOString().slice(0, -1);
    await check(() =>
      expect(getCalls.mock.lastCall).toEqual([
        '/admin/orders',
        {
          params: {
            customerId: A,
            keyword: 'ALPHA',
            status: 'CONFIRMED',
            page: 0,
            size: 20,
            sort: 'createdAt,desc',
            createdFrom: dateFrom,
            createdTo: dateTo,
          },
        },
      ]),
    );
    expect(link('Về danh sách khách hàng')?.getAttribute('href')).toBe(list);
    await act(
      () =>
        new Promise<void>((resolve) => {
          window.addEventListener('popstate', () => resolve(), { once: true });
          window.history.back();
        }),
    );
    await check(() => expect(window.location.pathname + window.location.search).toBe(list));
  });

  it('keeps the existing customer row and focus on the current page after a 403', async () => {
    useAuthStore.setState({ role: 'ADMIN' });
    useUiStore.setState({ toasts: [] });
    const patch = vi.spyOn(apiClient, 'patch').mockRejectedValue(fail('FORBIDDEN'));
    const list = '/customers?keyword=Same&status=ACTIVE&page=2&size=20&sort=createdAt%2Cdesc';
    await open(list);
    await check(() => expect(container.querySelector('[aria-label="Thao tác khách hàng"]')).toBeTruthy());
    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="Thao tác khách hàng"]');
    const rect = new DOMRect(10, 10, 24, 24);
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue(Object.assign([rect], {
      item: (index: number) => index === 0 ? rect : null,
    }));
    await click(trigger);
    expect(document.activeElement?.textContent?.trim()).toBe('Xem chi tiết');
    const menu = document.querySelector('[role=menu]');
    await dispatch(() => { menu?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })); });
    expect(document.activeElement?.textContent?.trim()).toBe('Xóa mềm');
    await dispatch(() => { menu?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(document.activeElement).toBe(trigger);
    await click(trigger);
    await click(button('Khóa'));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Hoạt động → Đã khóa');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(profileA.email);
    expect(patch).not.toHaveBeenCalled();
    await click(button('Hủy'));
    expect(document.activeElement).toBe(trigger);
    await click(trigger);
    await click(button('Khóa'));
    await click(button('Khóa'));
    await check(() => expect(useUiStore.getState().toasts.at(-1)?.message).toContain('quyền'));
    expect(patch).toHaveBeenCalledExactlyOnceWith('/admin/customers/' + A + '/status', {
      status: 'LOCKED',
      writeVersion: '0:0',
    });
    expect(window.location.pathname + window.location.search).toBe(list);
    expect(document.activeElement).toBe(trigger);
    expect(container.textContent).toContain('Hoạt động');
  });

  it('returns from an empty last page after locking while preserving search, filter, sort and focus', async () => {
    useAuthStore.setState({ role: 'ADMIN' });
    useUiStore.setState({ toasts: [] });
    let locked = false;
    let finishSave: (() => void) | undefined;
    const loading = new Promise<AdminCustomer>((resolve) => {
      finishSave = () => {
        locked = true;
        resolve({ ...profileB, status: 'LOCKED' });
      };
    });
    const patch = vi.spyOn(apiClient, 'patch').mockReturnValue(loading);
    getCalls.mockImplementation((path, config) => {
      if (path === '/admin/customers') {
        const params: unknown = config?.params;
        const secondPage =
          typeof params === 'object' && params !== null && 'page' in params && params.page === 1;
        const result = secondPage
          ? locked
            ? pageOf([], 1, 1, 1)
            : pageOf([profileB], 1, 2, 2)
          : pageOf([profileA]);
        return Promise.resolve(result);
      }
      return get(path, config);
    });

    await open('/customers?keyword=Same&status=ACTIVE&page=1&size=1&sort=email%2Casc');
    await check(() => expect(container.textContent).toContain(profileB.email));
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Thao tác khách hàng"]'));
    await click(button('Khóa'));
    await click(button('Khóa'));
    await check(() => expect(container.textContent).toContain('Đang lưu…'));
    await dispatch(() => finishSave?.());
    await check(() => expect(container.textContent).toContain(profileA.email));
    expect(patch).toHaveBeenCalledExactlyOnceWith('/admin/customers/' + B + '/status', {
      status: 'LOCKED',
      writeVersion: '0:0',
    });
    const params = new URLSearchParams(window.location.search);
    expect(Object.fromEntries(params)).toMatchObject({
      keyword: 'Same',
      status: 'ACTIVE',
      page: '0',
      size: '1',
      sort: 'email,asc',
    });
    expect(useUiStore.getState().toasts.at(-1)?.message).toBe(
      'Đã lưu. Trạng thái khách hàng: Đã khóa. Khách hàng vừa lưu không còn khớp bộ lọc hiện tại.',
    );
    await check(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Danh sách khách hàng'),
    );
  });

  it.each([
    [A, U_A, '#ALPHA', '#BETA'],
    [B, U_B, '#BETA', '#ALPHA'],
  ])(
    'loads deep link for profile %s, including on a fresh mount',
    async (id, wrongId, ownOrder, otherOrder) => {
      const path = routes.customers.detail(id) + '?tab=orders&customerId=' + wrongId;
      await open(path);
      await check(() => expect(link(ownOrder)).toBeTruthy());
      expect(link(otherOrder)).toBeUndefined();
      expect(getCalls.mock.lastCall?.[1]).toMatchObject({ params: { customerId: id } });

      await dispatch(() => root.unmount());
      client.clear();
      root = createRoot(container);
      getCalls.mockClear();
      await dispatch(() => root.render(renderApp()));
      await check(() => expect(link(ownOrder)).toBeTruthy());
      expect(getCalls.mock.calls.map(([endpoint]) => endpoint)).toEqual([
        '/admin/customers/' + id,
        '/admin/orders',
      ]);
    },
  );

  it('denies a non-admin-surface role at the route guard without fetching the profile', async () => {
    useAuthStore.setState({ role: null });
    await open(routes.customers.detail(A));
    await check(() => expect(window.location.pathname).toBe('/403'));
    expect(getCalls).not.toHaveBeenCalled();
  });

  it('recognizes a soft-deleted profile and never loads its orders', async () => {
    getCalls.mockRejectedValueOnce(fail('CUSTOMER_NOT_FOUND'));
    await open(routes.customers.detail(A) + '?tab=orders');
    await check(() => expect(container.textContent).toContain('Không tìm thấy khách hàng'));
    expect(link('Về danh sách khách hàng')?.getAttribute('href')).toBe(routes.customers.list);
    expect(getCalls.mock.calls.map(([path]) => path)).toEqual(['/admin/customers/' + A]);
    expect(link('Đơn hàng')).toBeUndefined();
  });

  it('does not request orders for an inverted date range', async () => {
    await open(
      routes.customers.detail(A) + '?tab=orders&createdFrom=2026-01-21&createdTo=2026-01-20',
    );
    await check(() =>
      expect(container.textContent).toContain('Ngày kết thúc phải từ ngày bắt đầu trở đi.'),
    );
    expect(getCalls.mock.calls.map(([path]) => path)).toEqual(['/admin/customers/' + A]);
  });

  it('retries failed order loads and renders a separate empty state', async () => {
    getCalls.mockImplementation((path, config) =>
      path === '/admin/orders' ? Promise.reject(fail('INTERNAL_SERVER_ERROR')) : get(path, config),
    );
    await open(routes.customers.detail(A) + '?tab=orders');
    await check(() => expect(container.textContent).toContain('Không tải được đơn hàng của khách.'));
    getCalls.mockImplementation((path, config) =>
      path === '/admin/orders'
        ? (Promise.resolve(pageOf([])) as ReturnType<typeof apiClient.get>)
        : get(path, config),
    );
    await click(button('Thử lại'));
    await check(() => expect(container.textContent).toContain('Chưa có đơn hàng'));
  });

  it('denies address and order tabs independently without fetching either protected resource', async () => {
    allowedGrants.delete('customer.address.read');
    allowedGrants.delete('order.read');
    await open(routes.customers.detail(A) + '?tab=addresses');
    await check(() => expect(container.textContent).toContain('Bạn không có quyền xem địa chỉ'));
    await click(link('Đơn hàng'));
    await check(() => expect(container.textContent).toContain('Bạn không có quyền xem đơn hàng'));
    await click(link('Hồ sơ'));
    expect(container.textContent).not.toContain('Đơn hàng gần nhất');
    expect(container.textContent).toContain(profileA.email);
    expect(getCalls.mock.calls.map(([path]) => path)).toEqual([`/admin/customers/${A}`]);
  });

  it('removes the mounted profile and cached data when customer.read is revoked', async () => {
    await open(routes.customers.detail(A));
    await check(() => expect(container.textContent).toContain(profileA.email));
    expect(client.getQueryData(queryKeys.customers.detail(A))).toBeTruthy();
    allowedGrants.delete('customer.read');
    await act(() => client.invalidateQueries({ queryKey: queryKeys.users.sessionPermissions(U_A) }));
    await check(() => expect(container.textContent).toContain('Bạn không có quyền xem dữ liệu khách hàng'));
    expect(container.textContent).not.toContain(profileA.email);
    expect(client.getQueryData(queryKeys.customers.detail(A))).toBeUndefined();
  });

  it('rechecks customer.write after confirmation and never writes with a revoked grant', async () => {
    useAuthStore.setState({ role: 'ADMIN' });
    const patch = vi.spyOn(apiClient, 'patch');
    await open(routes.customers.detail(A));
    await check(() => expect(container.querySelector('[aria-label="Thao tác khách hàng"]')).toBeTruthy());
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Thao tác khách hàng"]'));
    await click(button('Khóa'));
    expect(document.querySelector('[role=dialog]')?.textContent).toContain('Hoạt động → Đã khóa');
    allowedGrants.delete('customer.write');
    await click(button('Khóa'));
    await check(() => expect(button('Sửa hồ sơ')?.disabled).toBe(true));
    expect(patch).not.toHaveBeenCalled();
    expect(container.textContent).toContain(profileA.email);
  });

  it('removes only the selected filter chip without resetting sort or another active filter', async () => {
    await open('/customers?status=ACTIVE&gender=OTHER&sort=createdAt%2Cdesc&page=2');
    await check(() => expect(container.querySelector('[aria-label="Bỏ lọc Giới tính: Khác"]')).toBeTruthy());
    await click(container.querySelector<HTMLButtonElement>('[aria-label="Bỏ lọc Giới tính: Khác"]'));
    await check(() => {
      const params = new URLSearchParams(window.location.search);
      expect(params.has('gender')).toBe(false);
      expect(params.get('status')).toBe('ACTIVE');
      expect(params.get('sort')).toBe('createdAt,desc');
      expect(params.get('page')).toBe('0');
    });
  });

  it('lets admins submit the existing profile form against the profile ID', async () => {
    useAuthStore.setState({ role: 'ADMIN' });
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue(profileA);
    await open(routes.customers.detail(A));
    await check(() => expect(container.textContent).toContain(profileA.email));
    await click(button('Sửa hồ sơ'));
    const name = document.querySelector<HTMLInputElement>('[name="firstName"]');
    await enter(name, 'Updated');
    await click(button('Lưu thay đổi'));
    await check(() =>
      expect(patch).toHaveBeenCalledWith(
        '/admin/customers/' + A,
        expect.objectContaining({ firstName: 'Updated' }),
      ),
    );
  });
});
