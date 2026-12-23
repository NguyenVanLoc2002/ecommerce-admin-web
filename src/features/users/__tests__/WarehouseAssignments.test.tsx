import '@testing-library/jest-dom/vitest';
import { notifyManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { WarehouseAssignments } from '../components/WarehouseAssignments';
import type { AssignmentView } from '../services/staffPermissionService';

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('@/shared/lib/axios', () => ({ apiClient: { get, put } }));

const id = 'staff-fixture';
const actor = 'administrator-fixture';
const warehouseId = 'warehouse-fixture';
const key = ['warehouse-assignments', actor, id];
const path = `/admin/users/${id}/warehouse-assignments`;

function assignment(version: string, assigned: boolean): AssignmentView {
  return {
    userId: id,
    version,
    kind: 'STAFF_ACCESS',
    warehouseIds: assigned ? [warehouseId] : [],
    candidates: [{ id: warehouseId, name: 'Kho thử nghiệm' }],
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function button(label: string, scope: ParentNode = document) {
  const result = [...scope.querySelectorAll('button')].find(
    (element) =>
      element.textContent?.trim() === label || element.getAttribute('aria-label') === label,
  );
  if (!result) throw new Error(`Missing button: ${label}`);
  return result;
}

function dialog() {
  const result = document.querySelector('[role="dialog"]');
  if (!result) throw new Error('Missing dialog');
  return result;
}

function ui(action: () => void) {
  return act(() => {
    action();
    return Promise.resolve();
  });
}

describe('Warehouse assignment review with a real query cache', () => {
  let host: HTMLDivElement;
  let root: Root;
  let cache: QueryClient;
  let nextRead: AssignmentView;
  let refetch: ReturnType<typeof deferred>;
  let related: ReturnType<typeof vi.fn<() => Promise<string>>>;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    notifyManager.setScheduler(queueMicrotask);
    get.mockReset().mockImplementation(() => Promise.resolve(nextRead));
    put.mockReset();
    refetch = deferred();
    related = vi
      .fn()
      .mockResolvedValueOnce('initial')
      .mockImplementation(() => refetch.promise.then(() => 'updated'));
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(async () => {
    await ui(() => {
      refetch.resolve();
      root.unmount();
    });
    cache.clear();
    host.remove();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
    vi.unstubAllGlobals();
  });

  function Related() {
    useQuery({ queryKey: queryKeys.users.permissions(id), queryFn: related });
    return null;
  }

  async function openReview(assigned: boolean) {
    nextRead = assignment('1:1', assigned);
    await ui(() =>
      root.render(
        <QueryClientProvider client={cache}>
          <Related />
          <WarehouseAssignments actor={actor} id={id} />
        </QueryClientProvider>,
      ),
    );
    await act(async () => vi.waitFor(() => expect(button('Thay đổi phân công')).toBeEnabled()));
    await ui(() => button('Thay đổi phân công').click());
    const select = dialog().querySelector('select')!;
    const reason = dialog().querySelector('textarea')!;
    await ui(() => {
      select.value = warehouseId;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        reason,
        'QA',
      );
      reason.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await ui(() => button('Xem lại phân công').click());
    expect(dialog()).toHaveTextContent('Phiên bản 1:1');
  }

  it.each([true, false])(
    'does not warn during a successful pending invalidation (initial assigned=%s)',
    async (assigned) => {
      await openReview(assigned);
      put.mockImplementation(() => {
        nextRead = assignment('1:2', !assigned);
        return Promise.resolve(nextRead);
      });
      await ui(() => button('Xác nhận lưu', dialog()).click());
      await act(async () =>
        vi.waitFor(() => {
          expect(cache.getQueryData<AssignmentView>(key)?.version).toBe('1:2');
          expect(related.mock.calls.length).toBeGreaterThan(1);
        }),
      );
      // The authoritative assignment response is cached while the sibling query is deliberately pending.
      expect(dialog()).not.toHaveTextContent('Dữ liệu đã thay đổi. Hãy tải lại.');
      expect(dialog()).toHaveTextContent('Đang cập nhật phân công kho');
      expect([...dialog().querySelectorAll('button')].every((b) => b.disabled)).toBe(true);
      expect(dialog().textContent).not.toContain('Tải lại phân công');
      expect(put).toHaveBeenCalledExactlyOnceWith(`${path}/${warehouseId}`, {
        assigned: !assigned,
        version: '1:1',
        reason: 'QA',
      });
      await ui(() => refetch.resolve());
      await act(async () =>
        vi.waitFor(() => {
          expect(document.querySelector('[role="dialog"]')).toBeNull();
          expect(host).toHaveTextContent('Đã cập nhật phân công kho.');
          expect(host).toHaveTextContent(
            `Kho trong phạm vi nhìn thấy — ${assigned ? 'Chưa có kho' : 'Kho thử nghiệm'}`,
          );
        }),
      );
      expect(put).toHaveBeenCalledTimes(1);
    },
  );

  it('blocks a genuinely stale review before sending a write', async () => {
    await openReview(false);
    await ui(() => cache.setQueryData(key, assignment('1:2', true)));
    expect(dialog()).toHaveTextContent('Dữ liệu đã thay đổi. Hãy tải lại.');
    expect(button('Tải lại phân công', dialog())).toBeEnabled();
    expect(dialog().textContent).not.toContain('Xác nhận lưu');
    expect(put).not.toHaveBeenCalled();
  });

  it('keeps the explicit recovery path for a true server conflict without retrying', async () => {
    await openReview(true);
    put.mockRejectedValue(
      new AppError({
        success: false,
        code: 'CONCURRENT_MODIFICATION',
        message: 'Conflict',
        path,
        timestamp: '2026-12-23T00:00:00Z',
      }),
    );
    await ui(() => button('Xác nhận lưu', dialog()).click());
    await act(async () =>
      vi.waitFor(() => {
        expect(host.querySelector('[role="alert"]')).toHaveTextContent(
          'Phân công đã thay đổi. Hãy tải lại trước khi xác nhận.',
        );
      }),
    );
    expect(button('Tải lại phân công')).toBeEnabled();
    expect(put).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
