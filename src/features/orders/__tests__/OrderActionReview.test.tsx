import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OrderActionPanel } from '../components/OrderActionPanel';
import type { CancellationOperation } from '../services/orderService';
import type { Order } from '../types/order.types';

const mock = vi.hoisted(() => ({
  cancellation: vi.fn<() => Pick<CancellationOperation, 'status' | 'idempotencyKey'> | null>(),
  refresh: vi.fn(),
  mutate: vi.fn(),
  reconcile: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('@/shared/hooks/useConfirmDialog', () => ({
  useConfirmDialog: () => ({ confirm: mock.confirm }),
}));
vi.mock('@/shared/stores/uiStore', () => ({
  toast: { success: vi.fn(), warning: vi.fn() },
}));
vi.mock('../hooks/useUpdateOrderStatus', () => ({
  useOrderAction: () => ({ isPending: false, mutateAsync: mock.mutate }),
}));
vi.mock('../hooks/useCancellationOperation', () => ({
  useCancellationOperation: () => ({
    data: mock.cancellation(),
    isSuccess: true,
    refetch: mock.refresh,
    reconcile: { isPending: false, mutateAsync: mock.reconcile },
  }),
}));

const order = {
  id: 'fixture-only',
  orderCode: 'W3-ORDER-QA',
  status: 'PENDING',
  paymentMethod: 'COD',
  paymentStatus: 'PENDING',
} as const satisfies Pick<Order, 'id' | 'orderCode' | 'status' | 'paymentMethod' | 'paymentStatus'>;

let host: HTMLDivElement;
let root: Root;
let recheckGrant: ReturnType<typeof vi.fn<() => Promise<boolean>>>;

function render(status?: CancellationOperation['status'], canWrite = true, canCancel = true) {
  const value = status ? { idempotencyKey: 'synthetic', status } : null;
  mock.cancellation.mockReturnValue(value);
  mock.refresh.mockResolvedValue({ isSuccess: true, data: value });
  void act(() => root.render(<OrderActionPanel order={order as Order} refetch={vi.fn()}
    canWrite={canWrite} canCancel={canCancel} recheckGrant={recheckGrant} />));
}

const button = (label: string, scope: ParentNode = host) =>
  [...scope.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label);

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  recheckGrant = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  mock.confirm.mockResolvedValue(true);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});

afterEach(() => {
  void act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('offers only a read refresh while a cancellation call is pending', () => {
  render('PENDING');
  expect(button('Kiểm tra lại kết quả')).toBeDefined();
  expect(button('Hãng xác nhận đã hủy')).toBeUndefined();
  expect(button('Yêu cầu hủy đơn')).toBeUndefined();
  expect(button('Xác nhận đơn')).toBeUndefined();
});

it('requires actual verification notes while a prior result is unknown', async () => {
  render('UNKNOWN');
  mock.reconcile.mockResolvedValue({ idempotencyKey: 'synthetic', status: 'REJECTED' });
  expect(button('Yêu cầu hủy đơn')).toBeUndefined();
  void act(() => button('Hãng xác nhận còn hoạt động')!.click());
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const submit = button('Xác nhận còn hoạt động', dialog)!;
  expect(submit.disabled).toBe(true);
  const textarea = dialog.querySelector<HTMLTextAreaElement>('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, 'Đã kiểm tra báo cáo hãng.');
    Simulate.change(textarea);
    await Promise.resolve();
  });
  expect(submit.disabled).toBe(false);
  await act(async () => { submit.click(); await Promise.resolve(); });
  expect(recheckGrant).toHaveBeenCalledWith('order.write.restricted');
  expect(mock.reconcile).toHaveBeenCalledExactlyOnceWith({ confirmed: false, note: 'Đã kiểm tra báo cáo hãng.' });
  expect(mock.mutate).not.toHaveBeenCalled();
});

it('does not invoke a status action after live permission revocation', async () => {
  render();
  recheckGrant.mockResolvedValue(false);
  await act(async () => { button('Xác nhận đơn')!.click(); await Promise.resolve(); });
  expect(mock.mutate).not.toHaveBeenCalled();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Không còn quyền');
});

it('omits commands from a read-only session', () => {
  render('UNKNOWN', false, false);
  expect(button('Hãng xác nhận đã hủy')).toBeUndefined();
  expect(button('Xác nhận đơn')).toBeUndefined();
  expect(button('Kiểm tra lại kết quả')).toBeDefined();
});


it('allows a first cancellation only after a successful lookup with no prior operation', () => {
  render();
  expect(button('Yêu cầu hủy đơn')).toBeDefined();
  expect(button('Hãng xác nhận còn hoạt động')).toBeUndefined();
});

it('explains why a rejected cancellation cannot be submitted again without blocking normal order progress', () => {
  render('REJECTED');
  expect(host.querySelector('[role="status"]')?.textContent).toContain('không thể tạo yêu cầu mới');
  expect(button('Yêu cầu hủy đơn')).toBeUndefined();
  expect(button('Hãng xác nhận còn hoạt động')).toBeUndefined();
  expect(button('Xác nhận đơn')).toBeDefined();
});

it('does not allow progress on a stale order snapshot after cancellation is confirmed', () => {
  render('CONFIRMED');
  expect(button('Yêu cầu hủy đơn')).toBeUndefined();
  expect(button('Xác nhận đơn')).toBeUndefined();
});

it('blocks a status action when cancellation becomes confirmed after the dialog opens', async () => {
  render();
  mock.refresh.mockResolvedValue({ isSuccess: true, data: { status: 'CONFIRMED' } });
  await act(async () => { button('Xác nhận đơn')!.click(); await Promise.resolve(); });
  expect(mock.mutate).not.toHaveBeenCalled();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('chưa cho phép cập nhật đơn');
});


async function fillCancellationReason(dialog: ParentNode) {
  const textarea = dialog.querySelector<HTMLTextAreaElement>('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, 'Lý do kiểm thử đã xác minh.');
    Simulate.change(textarea);
    await Promise.resolve();
  });
}

it('rechecks the restricted cancellation grant after the confirmation opens', async () => {
  render();
  void act(() => button('Yêu cầu hủy đơn')!.click());
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  await fillCancellationReason(dialog);
  recheckGrant.mockResolvedValue(false);
  await act(async () => { button('Gửi yêu cầu hủy', dialog)!.click(); await Promise.resolve(); });
  expect(recheckGrant).toHaveBeenCalledWith('order.write.restricted');
  expect(mock.mutate).not.toHaveBeenCalled();
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Không còn quyền');
});

it('submits one cancellation even when two form submit events arrive together', async () => {
  render();
  void act(() => button('Yêu cầu hủy đơn')!.click());
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  await fillCancellationReason(dialog);
  const form = dialog.querySelector('form')!;
  mock.mutate.mockResolvedValue({ idempotencyKey: 'synthetic', status: 'PENDING' });
  await act(async () => {
    Simulate.submit(form);
    Simulate.submit(form);
    await Promise.resolve();
  });
  expect(mock.mutate).toHaveBeenCalledExactlyOnceWith({ action: 'cancel', reason: 'Lý do kiểm thử đã xác minh.' });
});
