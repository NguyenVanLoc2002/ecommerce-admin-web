import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialogProvider } from '@/shared/components/ui/ConfirmDialog';
import { AppError } from '@/shared/types/api.types';
import { PromotionForm } from '../components/PromotionForm';
import { promotionService } from '../services/promotionService';
import type { Promotion } from '../types/promotion.types';

const promotion: Promotion = {
  writeVersion: '0',
  id: 'ecb00000-0000-4000-8000-000000000001',
  name: 'Ưu đãi LOCEN',
  description: null,
  scope: 'ORDER',
  discountType: 'PERCENTAGE',
  discountValue: 20,
  maxDiscountAmount: 100000,
  minimumOrderAmount: 0,
  active: true,
  startDate: '2026-12-01T02:00:29',
  endDate: '2026-12-31T17:00:41',
  usageLimit: 20,
  usageCount: 4,
  rules: [],
  createdAt: '2026-11-28T03:00:00',
  updatedAt: '2026-11-28T03:00:00',
};

describe('promotion editor confirms writes against the existing contract', () => {
  let container: HTMLDivElement;
  let root: Root;
  const recheck = vi.fn(() => Promise.resolve(true));
  const reload = vi.fn(() => Promise.resolve());
  const success = vi.fn();

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await renderEditor(promotion);
  });

  async function renderEditor(record: Promotion) {
    await act(() => Promise.resolve().then(() => root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
        <ConfirmDialogProvider>
          <PromotionForm promotion={record} onSuccess={success} onCancel={() => undefined}
            onReload={reload} onDirtyState={() => undefined} recheckWrite={recheck} />
        </ConfirmDialogProvider>
      </QueryClientProvider>,
    )));
  }

  afterEach(async () => {
    await act(() => Promise.resolve().then(() => root.unmount()));
    container.remove();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  function button(label: string) {
    return Array.from(document.querySelectorAll('button')).find((entry) => entry.textContent?.trim() === label)!;
  }

  async function set(id: string, value: string) {
    await act(() => Promise.resolve().then(() => {
      const input = container.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      Simulate.change(input);
    }));
  }

  async function review() {
    await act(() => Promise.resolve().then(() => Simulate.submit(container.querySelector('form')!)));
  }

  it('blocks an edit when the original GET lacks a version', async () => {
    await act(() => Promise.resolve().then(() => root.render(null)));
    await renderEditor({ ...promotion, writeVersion: undefined });
    const update = vi.spyOn(promotionService, 'update');
    await set('discountValue', '25');
    await review();
    await act(() => Promise.resolve(button('Lưu thay đổi').click()));
    expect(container.textContent).toContain('Thiếu phiên bản');
    expect(update).not.toHaveBeenCalled();
  });

  it('requires a review, keeps immutable fields disabled, and suspends duplicate confirmation', async () => {
    let complete: (value: Promotion) => void = () => undefined;
    const update = vi.spyOn(promotionService, 'update').mockImplementation(
      () => new Promise((resolve) => { complete = resolve; }),
    );
    expect(container.querySelector<HTMLSelectElement>('#scope')?.disabled).toBe(true);
    expect(container.querySelector<HTMLSelectElement>('#discountType')?.disabled).toBe(true);
    await set('discountValue', '25');
    await renderEditor({ ...promotion, writeVersion: '1' });
    await review();
    expect(update).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('20%');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('25%');
    await act(() => Promise.resolve().then(() => {
      const save = button('Lưu thay đổi');
      Simulate.click(save);
      Simulate.click(save);
    }));
    expect(update).toHaveBeenCalledExactlyOnceWith(promotion.id, { discountValue: 25, writeVersion: '0' });
    await act(() => Promise.resolve().then(() => complete({ ...promotion, discountValue: 25 })));
    expect(success).toHaveBeenCalledWith({ ...promotion, discountValue: 25 }, false);
  });

  it('does not claim that a blank field clears an existing quota', async () => {
    const update = vi.spyOn(promotionService, 'update');
    await set('usageLimit', '');
    await review();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).toContain('Giới hạn lượt không thể xóa bằng trường trống');
    expect(update).not.toHaveBeenCalled();
  });

  it('does not send a write when the fresh permission check fails', async () => {
    const update = vi.spyOn(promotionService, 'update');
    recheck.mockResolvedValueOnce(false);
    await set('discountValue', '27');
    await review();
    await act(() => Promise.resolve().then(() => Simulate.click(button('Lưu thay đổi'))));
    expect(update).not.toHaveBeenCalled();
    expect(button('Xem lại').disabled).toBe(true);
  });

  it('blocks further changes on a conflict until the operator reloads', async () => {
    const update = vi.spyOn(promotionService, 'update').mockRejectedValue(
      new AppError({ success: false, code: 'CONCURRENT_MODIFICATION', message: '', path: '', timestamp: '' }),
    );
    await set('discountValue', '26');
    await review();
    await act(() => Promise.resolve().then(() => Simulate.click(button('Lưu thay đổi'))));
    expect(update).toHaveBeenCalledTimes(1);
    expect(recheck).toHaveBeenCalledTimes(1);
    expect(button('Xem lại').disabled).toBe(true);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Dữ liệu vừa thay đổi');
    await act(() => Promise.resolve().then(() => Simulate.click(button('Tải lại bản ghi (bỏ thay đổi chưa lưu)'))));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
