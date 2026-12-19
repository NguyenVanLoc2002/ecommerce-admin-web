import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Review } from '../types/review.types';
import { ReviewDrawer } from '../components/ReviewDrawer';

const { useReview } = vi.hoisted(() => ({ useReview: vi.fn() }));
vi.mock('../hooks/useReview', () => ({ useReview }));

const pending: Review = {
  id: 'review-1',
  customerId: 'customer-1',
  customerName: 'Test Customer',
  productId: 'product-1',
  productName: 'Linen shirt',
  variantId: 'variant-1',
  variantName: null,
  sku: null,
  orderItemId: 'order-item-1',
  rating: 4,
  comment: 'a'.repeat(900),
  status: 'PENDING',
  adminNote: null,
  moderatedAt: null,
  moderatedBy: null,
  createdAt: '2026-01-12T09:00:00Z',
  updatedAt: null,
  isDeleted: false,
};

describe('ReviewDrawer', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  const onModerate = vi.fn();
  const onStartReject = vi.fn();
  const onCancelReject = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    useReview.mockReturnValue({ data: pending });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  function render(
    overrides: {
      canWrite?: boolean;
      isModerating?: boolean;
      hasConflict?: boolean;
      isRejecting?: boolean;
    } = {},
  ) {
    act(() =>
      root.render(
        <ReviewDrawer
          id={pending.id}
          onClose={onClose}
          canWrite
          isModerating={false}
          hasConflict={false}
          isRejecting={false}
          onStartReject={onStartReject}
          onCancelReject={onCancelReject}
          onModerate={onModerate}
          {...overrides}
        />,
      ),
    );
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('Expected the review drawer to open');
    return dialog;
  }

  function press(target: HTMLElement, key: string, options?: KeyboardEventInit) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }));
  }

  it('shows the full comment and only applies shortcuts when the drawer itself has focus', () => {
    const dialog = render();
    const close = dialog.querySelector<HTMLButtonElement>('[aria-label="Đóng"]')!;
    expect(document.activeElement).toBe(dialog);
    expect(dialog.textContent).toContain(pending.comment);

    close.focus();
    press(close, 'a');
    dialog.focus();
    press(dialog, 'a', { ctrlKey: true });
    press(dialog, 'a', { repeat: true });
    expect(onModerate).not.toHaveBeenCalled();

    press(dialog, 'a');
    expect(onModerate).toHaveBeenCalledExactlyOnceWith(pending, { status: 'APPROVED' });
    press(dialog, 'r');
    expect(onStartReject).toHaveBeenCalledTimes(1);
  });

  it('keeps keyboard moderation disabled for read-only users and while processing', () => {
    let dialog = render({ canWrite: false });
    press(dialog, 'a');
    press(dialog, 'r');
    expect(dialog.textContent).not.toContain('Khi khung chi tiết');

    dialog = render({ isModerating: true });
    press(dialog, 'a');
    press(dialog, 'r');
    expect(onModerate).not.toHaveBeenCalled();
    expect(onStartReject).not.toHaveBeenCalled();
  });

  it('keeps typing in the rejection form and uses Escape to cancel the reason first', () => {
    const dialog = render({ isRejecting: true });
    const reason = dialog.querySelector<HTMLTextAreaElement>('textarea')!;
    reason.focus();
    press(reason, 'a');
    press(reason, 'r');
    expect(onModerate).not.toHaveBeenCalled();
    expect(onStartReject).not.toHaveBeenCalled();

    press(reason, 'Escape');
    expect(onCancelReject).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('announces the conflict and displays the latest server result without moderation controls', () => {
    useReview.mockReturnValue({
      data: { ...pending, status: 'REJECTED', adminNote: 'Already handled by another moderator.' },
    });
    const dialog = render({ hasConflict: true });
    expect(dialog.querySelector('[role="status"]')?.textContent).toContain('đã được kiểm duyệt');
    expect(dialog.textContent).toContain('Đã từ chối');
    expect(dialog.textContent).toContain('Already handled by another moderator.');
    expect(dialog.querySelectorAll('button')).toHaveLength(1);
    press(dialog, 'a');
    expect(onModerate).not.toHaveBeenCalled();
  });
});
