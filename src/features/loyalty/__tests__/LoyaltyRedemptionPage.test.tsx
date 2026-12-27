import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Breadcrumb } from '@/shared/components/layout/Breadcrumb';
import { BreadcrumbProvider } from '@/shared/components/layout/BreadcrumbProvider';
import { LoyaltyRedemptionPage } from '../pages/LoyaltyRedemptionPage';
import type { Redemption } from '../types/loyalty.types';

const id = '63000000-0000-4000-8000-000000000001';
const fixture: Redemption = {
  redemptionId: id, rewardId: id, programId: id, customerId: id,
  rewardName: 'Quà fixture', rewardVersion: 1, points: 80, availablePoints: 100, status: 'ACCEPTED',
  acceptedAt: '2026-12-04T02:00:00Z', targetAt: '2026-12-11T02:00:00Z',
  reviewRequired: false, events: [], restockPending: false,
};
const capability = vi.hoisted(() => ({
  data: undefined as unknown, isFetchedAfterMount: true, isError: false, error: undefined as unknown,
  refetch: vi.fn(),
}));
vi.mock('../hooks/useLoyalty', () => ({
  useLoyaltyCapabilities: () => capability,
  useRedemption: () => ({ data: fixture, isError: false, refetch: vi.fn() }),
}));
vi.mock('../components/RedemptionOperationsPanel', () => ({ RedemptionOperationsPanel: () => <div>Operations request marker</div> }));
vi.mock('../components/RedemptionLedger', () => ({
  RedemptionLedger: () => <div>Ledger request marker</div>,
}));
vi.mock('../components/RedemptionActionModal', () => ({
  RedemptionActionModal: () => <div>Action modal marker</div>,
}));

describe('redemption capability UI gates', () => {
  let container: HTMLDivElement;
  let root: Root;
  const render = async (tab = '') => {
    await act(() => {
      root.render(<MemoryRouter initialEntries={['/loyalty/redemptions/' + id + tab]}>
        <BreadcrumbProvider>
          <Breadcrumb />
          <Routes><Route path="/loyalty/redemptions/:redemptionId" element={<LoyaltyRedemptionPage />} /></Routes>
        </BreadcrumbProvider>
      </MemoryRouter>);
      return Promise.resolve();
    });
  };
  const buttons = () => Array.from(container.querySelectorAll('button')).map((button) => button.textContent);

  beforeEach(() => {
    capability.data = undefined;
    capability.isFetchedAfterMount = true;
    capability.isError = false;
    capability.error = undefined;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(() => {
      root.unmount();
      return Promise.resolve();
    });
    container.remove();
  });

  it.each([
    { name: 'detail', tab: '' },
    { name: 'ledger deep link', tab: '?tab=ledger' },
  ])('renders a stable generic breadcrumb on $name', async ({ tab }) => {
    capability.data = ['READ', 'HISTORY', 'CANCEL'];
    await render(tab);
    const breadcrumb = container.querySelector('nav[aria-label="Đường dẫn"]');
    expect(breadcrumb?.querySelector('[aria-current="page"]')?.textContent).toBe('Chi tiết lượt đổi quà');
    expect(breadcrumb?.textContent).not.toContain('Đang tải…');
    expect(breadcrumb?.textContent).not.toContain(id);
    expect(breadcrumb?.textContent).not.toContain(fixture.rewardName);
    if (tab) expect(container.textContent).toContain('Ledger request marker');
  });

  it('support receives cancel and history, not handover or exceptional resolution', async () => {
    capability.data = ['READ', 'HISTORY', 'CANCEL'];
    await render();
    expect(container.textContent).toContain('Operations request marker');
    expect(buttons()).toContain('Hủy lượt đổi');
    expect(buttons()).toContain('Sổ điểm');
    expect(buttons()).not.toContain('Bắt đầu bàn giao');
    expect(buttons()).not.toContain('Xác nhận không thể đáp ứng');
  });

  it('warehouse can hand over, but a history deep link cannot mount ledger', async () => {
    capability.data = ['READ', 'HANDOVER'];
    await render('?tab=ledger');
    expect(buttons()).toContain('Bắt đầu bàn giao');
    expect(buttons()).toContain('Xác nhận khách nhận quà');
    expect(buttons()).not.toContain('Hủy lượt đổi');
    expect(buttons()).not.toContain('Sổ điểm');
    expect(container.textContent).not.toContain('Ledger request marker');
  });

  it('cached capabilities after a failed refresh do not expose write controls or ledger', async () => {
    capability.data = ['READ', 'HISTORY', 'CANCEL'];
    capability.isError = true;
    capability.error = new Error('Capability unavailable');
    await render('?tab=ledger');
    expect(buttons()).not.toContain('Hủy lượt đổi');
    expect(buttons()).not.toContain('Sổ điểm');
    expect(container.textContent).not.toContain('Operations request marker');
    expect(container.textContent).not.toContain('Ledger request marker');
  });
});
