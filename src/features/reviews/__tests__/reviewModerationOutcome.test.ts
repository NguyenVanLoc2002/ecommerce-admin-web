import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import type { Review } from '../types/review.types';
import { approveReviewBatch, retryableApprovals } from '../hooks/reviewModerationOutcome';

const appError = (code: string) => new AppError({ success: false, code, path: '/test', message: code, timestamp: '' });
const target = (id: string) => ({ id, productName: 'Áo thử', customerName: `Khách ${id}` });

function review(id: string, status: Review['status'], isDeleted = false): Review {
  return {
    ...target(id), customerId: 'customer', productId: 'product', variantId: 'variant',
    variantName: null, sku: null, orderItemId: 'item', rating: 4, comment: null, status,
    adminNote: null, moderatedAt: null, moderatedBy: null, createdAt: '', updatedAt: null, isDeleted,
  };
}

describe('review batch outcome', () => {
  it('reports partial success and stops on revoked write authority', async () => {
    const targets = ['approved', 'retry', 'conflict', 'forbidden', 'not-run'].map(target);
    const approve = vi.fn((id: string) => {
      if (id === 'retry') return Promise.reject(new Error('temporary upstream'));
      if (id === 'conflict') return Promise.reject(appError('REVIEW_ALREADY_MODERATED'));
      if (id === 'forbidden') return Promise.reject(appError('FORBIDDEN'));
      return Promise.resolve();
    });
    const onProgress = vi.fn();
    const results = await approveReviewBatch({ targets, approve, onProgress });
    expect(results.map(({ outcome }) => outcome)).toEqual(['approved', 'failed', 'conflict', 'forbidden', 'not-run']);
    expect(approve.mock.calls.flat()).toEqual(['approved', 'retry', 'conflict', 'forbidden']);
    expect(retryableApprovals(results).map(({ id }) => id)).toEqual(['retry']);
    expect(onProgress.mock.calls.flat()).toEqual([1, 2, 3, 4, 5]);
  });

  it('checks authoritative review state before retrying a failed record and never rewrites a completed outcome', async () => {
    const targets = ['lost-success', 'deleted', 'pending'].map(target);
    const checkCurrent = vi.fn((id: string) => Promise.resolve(review(id, id === 'lost-success' ? 'APPROVED' : 'PENDING', id === 'deleted')));
    const approve = vi.fn().mockResolvedValue(null);
    const results = await approveReviewBatch({ targets, approve, checkCurrent, onProgress: vi.fn() });
    expect(results.map(({ outcome }) => outcome)).toEqual(['conflict', 'missing', 'approved']);
    expect(approve).toHaveBeenCalledExactlyOnceWith('pending');
    expect(checkCurrent.mock.calls.flat()).toEqual(['lost-success', 'deleted', 'pending']);
  });

  it('stops sending when the logged-in workspace is no longer current', async () => {
    let active = true;
    const approve = vi.fn(() => { active = false; return Promise.resolve(); });
    const results = await approveReviewBatch({
      targets: [target('a'), target('b')], approve, shouldContinue: () => active, onProgress: vi.fn(),
    });
    expect(results.map(({ outcome }) => outcome)).toEqual(['approved', 'not-run']);
    expect(approve).toHaveBeenCalledExactlyOnceWith('a');
  });
});
