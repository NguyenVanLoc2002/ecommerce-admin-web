import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { OrderFiltersDrawer } from '../components/OrderFiltersDrawer';
import { OrderPaymentSummary } from '../components/OrderPaymentSummary';
import { OrderStageBadge } from '../components/OrderStageBadge';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  void act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('submits PARTIALLY_REFUNDED unchanged from the filter drawer', () => {
  const apply = vi.fn();
  const close = vi.fn();
  void act(() => root.render(<OrderFiltersDrawer open filters={{ page: 0, size: 20 }} onApply={apply} onClose={close} onReset={vi.fn()} />));
  const drawer = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const status = [...drawer.querySelectorAll('select')].find((item) => item.parentElement?.parentElement?.textContent?.startsWith('Trạng thái thanh toán'))!;
  expect(status.querySelector('option[value="PARTIALLY_REFUNDED"]')?.textContent).toBe('Đã hoàn một phần');
  void act(() => { status.value = 'PARTIALLY_REFUNDED'; status.dispatchEvent(new Event('change', { bubbles: true })); });
  void act(() => { drawer.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(apply).toHaveBeenCalledExactlyOnceWith({ paymentStatus: 'PARTIALLY_REFUNDED' });
  expect(close).toHaveBeenCalledOnce();
});

it('shows pending and partial refunds distinctly without inferring a paid or refunded amount', () => {
  const partial = renderToStaticMarkup(<MemoryRouter><OrderPaymentSummary paymentMethod="ONLINE"
    paymentStatus="PARTIALLY_REFUNDED" totalAmount={120000} orderCode="FIXTURE" /></MemoryRouter>);
  const pending = renderToStaticMarkup(<OrderStageBadge kind="payment" status="PENDING" paymentMethod="COD" />);
  expect(partial).toContain('Đã hoàn một phần');
  expect(partial).toContain('Tổng theo đơn');
  expect(partial).not.toContain('Đã thu');
  expect(pending).toContain('Chưa thu');
});

it.each(['PENDING', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] as const)(
  'keeps order value separate from the amount collected for %s',
  (paymentStatus) => {
    const summary = renderToStaticMarkup(
      <MemoryRouter><OrderPaymentSummary paymentMethod="ONLINE" paymentStatus={paymentStatus}
        totalAmount={120000} orderCode="FIXTURE" /></MemoryRouter>,
    );
    expect(summary).toContain('Tổng theo đơn');
    expect(summary).not.toMatch(/Tổng thanh toán|Số tiền thực thu|Số tiền đã hoàn/);
  },
);
