import { isAxiosError } from 'axios';
import { AppError } from '@/shared/types/api.types';
import type { Review } from '../types/review.types';

export type ApprovalOutcome = 'approved' | 'conflict' | 'forbidden' | 'missing' | 'failed' | 'not-run';
export type ApprovalTarget = Pick<Review, 'id' | 'productName' | 'customerName'>;
export type ApprovalResult = ApprovalTarget & { outcome: ApprovalOutcome };

export function isReviewForbidden(error: unknown): boolean {
  return error instanceof AppError
    ? error.code === 'FORBIDDEN' || error.code === 'ACCOUNT_DISABLED'
    : isAxiosError(error) && error.response?.status === 403;
}

export function isReviewMissing(error: unknown): boolean {
  return error instanceof AppError
    ? error.code === 'NOT_FOUND' || error.code.endsWith('_NOT_FOUND')
    : isAxiosError(error) && error.response?.status === 404;
}

export function isReviewConflict(error: unknown): boolean {
  return error instanceof AppError && error.code === 'REVIEW_ALREADY_MODERATED';
}

export function retryableApprovals(results: ApprovalResult[]): ApprovalTarget[] {
  return results.filter(({ outcome }) => outcome === 'failed');
}

export async function approveReviewBatch({
  targets,
  checkCurrent,
  approve,
  shouldContinue = () => true,
  onProgress,
}: {
  targets: ApprovalTarget[];
  checkCurrent?: (id: string) => Promise<Review>;
  approve: (id: string) => Promise<unknown>;
  shouldContinue?: () => boolean;
  onProgress: (completed: number) => void;
}): Promise<ApprovalResult[]> {
  const results: ApprovalResult[] = [];
  let halted = false;

  for (const target of targets) {
    let outcome: ApprovalOutcome;
    if (halted || !shouldContinue()) {
      outcome = 'not-run';
    } else {
      try {
        // On a manual retry, an earlier write may have succeeded even if its response was lost.
        // The server still rechecks state atomically between this read and the PATCH.
        const current = checkCurrent ? await checkCurrent(target.id) : undefined;
        if (!shouldContinue()) {
          outcome = 'not-run';
        } else if (current && (current.id !== target.id || current.isDeleted)) {
          outcome = 'missing';
        } else if (current && current.status !== 'PENDING') {
          outcome = 'conflict';
        } else {
          await approve(target.id);
          outcome = 'approved';
        }
      } catch (error) {
        if (isReviewForbidden(error)) {
          outcome = 'forbidden';
          halted = true;
        } else if (isReviewConflict(error)) {
          outcome = 'conflict';
        } else if (isReviewMissing(error)) {
          outcome = 'missing';
        } else {
          outcome = 'failed';
        }
      }
    }
    results.push({ ...target, outcome });
    onProgress(results.length);
  }
  return results;
}
