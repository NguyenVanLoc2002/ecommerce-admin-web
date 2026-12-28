import { useEffect, useRef, type KeyboardEvent } from 'react';
import { CheckCheck, XCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { isReviewForbidden, isReviewMissing } from '../hooks/reviewModerationOutcome';
import { useReview } from '../hooks/useReview';
import type { Review, UpdateReviewStatusRequest } from '../types/review.types';
import { ReviewDetail } from './ReviewDetail';
import { ReviewRejectForm } from './ReviewRejectForm';

interface ReviewDrawerProps {
  id: string;
  onClose: () => void;
  canWrite: boolean;
  isModerating: boolean;
  hasConflict: boolean;
  isRejecting: boolean;
  rejectionError?: string;
  onStartReject: () => void;
  onCancelReject: () => void;
  onModerate: (review: Review, request: UpdateReviewStatusRequest) => void;
}

export function ReviewDrawer({
  id,
  onClose,
  canWrite,
  isModerating,
  hasConflict,
  isRejecting,
  rejectionError,
  onStartReject,
  onCancelReject,
  onModerate,
}: ReviewDrawerProps) {
  const { data: review, isLoading, isError, error, refetch } = useReview(id);
  const status = review?.status;
  const canModerate =
    canWrite && !hasConflict && !isError && review?.status === 'PENDING' && !review.isDeleted;
  const showingReason = canModerate && isRejecting;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const rejectButtonRef = useRef<HTMLButtonElement>(null);
  const previousReason = useRef(false);

  useEffect(() => {
    if (previousReason.current && !showingReason) {
      (rejectButtonRef.current ?? headingRef.current)?.focus();
    }
    previousReason.current = showingReason;
  }, [showingReason]);

  useEffect(() => {
    if (hasConflict || (status && status !== 'PENDING')) {
      headingRef.current?.focus();
    }
  }, [hasConflict, status]);

  function dismiss() {
    if (isModerating) return;
    if (showingReason) onCancelReject();
    else onClose();
  }

  function handleShortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (!canModerate || !review || isModerating || showingReason) return;
    // Single-letter actions apply only when the dialog surface itself has focus.
    if (
      event.target !== event.currentTarget ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;

    const key = event.key.toLowerCase();
    if (key === 'a') {
      event.preventDefault();
      onModerate(review, { status: 'APPROVED' });
    } else if (key === 'r') {
      event.preventDefault();
      onStartReject();
    }
  }

  return (
    <Drawer
      open
      title="Chi tiết đánh giá"
      size="lg"
      className="bottom-0 w-full max-w-full md:w-[560px] [&>div:first-child>button]:size-11"
      onClose={dismiss}
      onKeyDown={handleShortcut}
      footer={
        canModerate && !showingReason && review ? (
          <>
            <Button
              type="button"
              variant="primary"
              leftIcon={<CheckCheck className="size-4" />}
              onClick={() => onModerate(review, { status: 'APPROVED' })}
              disabled={isModerating}
              className="h-11"
            >
              Duyệt đánh giá
            </Button>
            <Button
              ref={rejectButtonRef}
              type="button"
              variant="secondary"
              leftIcon={<XCircle className="size-4" />}
              onClick={onStartReject}
              disabled={isModerating}
              className="h-11"
            >
              Từ chối
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
        {hasConflict && (
          <p
            role="status"
            className="rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-gray-900"
          >
            Đánh giá này đã được kiểm duyệt ở phiên khác. Dữ liệu đã được làm mới.
          </p>
        )}
        {isLoading ? (
          <SkeletonDetail />
        ) : isError || !review ? (
          <ErrorCard message={isReviewForbidden(error)
            ? 'Bạn không có quyền xem đánh giá này.'
            : isReviewMissing(error) ? 'Không tìm thấy đánh giá.' : 'Không thể tải chi tiết đánh giá.'}
            onRetry={isReviewForbidden(error) || isReviewMissing(error) ? undefined : () => void refetch()}
          />
        ) : (
          <>
            <h3 ref={headingRef} tabIndex={-1} className="font-semibold text-gray-900">
              {review.productName}
            </h3>
            {showingReason ? (
              <ReviewRejectForm
                isPending={isModerating}
                serverError={rejectionError}
                onCancel={onCancelReject}
                onReject={(adminNote) => onModerate(review, { status: 'REJECTED', adminNote })}
              />
            ) : (
              <>
                {canModerate && (
                  <p className="hidden text-xs text-gray-600 md:block">
                    Khi khung chi tiết đang được chọn, nhấn <kbd>A</kbd> để duyệt hoặc <kbd>R</kbd> để từ chối.
                  </p>
                )}
                <ReviewDetail review={review} />
              </>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
