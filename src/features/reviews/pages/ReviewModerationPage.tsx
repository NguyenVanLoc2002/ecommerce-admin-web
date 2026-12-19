import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { queryKeys } from '@/constants/queryKeys';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import type { RowSelectionState } from '@/shared/components/table/types';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useAuthStore } from '@/shared/stores/authStore';
import { toast, useUiStore } from '@/shared/stores/uiStore';
import { AppError, SoftDeleteState } from '@/shared/types/api.types';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import { BulkApproveBar } from '../components/BulkApproveBar';
import { ReviewDrawer } from '../components/ReviewDrawer';
import { ReviewTable } from '../components/ReviewTable';
import {
  approveReviewBatch,
  isReviewConflict,
  isReviewForbidden,
  retryableApprovals,
  type ApprovalResult,
  type ApprovalTarget,
} from '../hooks/reviewModerationOutcome';
import { useModerateReview } from '../hooks/useModerateReview';
import { usePendingReviews } from '../hooks/usePendingReviews';
import { getReviewActorKey, useReviewActorKey } from '../hooks/useReviewActorKey';
import { useReviewModerationPermission } from '../hooks/useReviewModerationPermission';
import { reviewService } from '../services/reviewService';
import type { Review, ReviewListParams, UpdateReviewStatusRequest } from '../types/review.types';

const DEFAULT_FILTERS: ReviewListParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,asc',
  status: 'PENDING',
  productId: undefined,
  customerId: undefined,
  minRating: undefined,
  maxRating: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

export function ReviewModerationPage() {
  const actorId = useReviewActorKey();
  return <ReviewModerationWorkspace key={actorId} actorId={actorId} />;
}

function ReviewModerationWorkspace({ actorId }: { actorId?: string }) {
  const [filters, setFilters] = useTableFilters<ReviewListParams>(DEFAULT_FILTERS, {
    numberKeys: ['minRating', 'maxRating'],
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationState: unknown = useLocation().state;
  const navigate = useNavigate();
  const reviewId = searchParams.get('reviewId') || undefined;
  const [rejectId, setRejectId] = useState<string>();
  const [conflictId, setConflictId] = useState<string>();
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkResults, setBulkResults] = useState<ApprovalResult[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastReviewId = useRef<string>();
  const actionInFlight = useRef(false);
  const activeWrite = useRef(false);
  const moderationPermission = useReviewModerationPermission();
  const readGranted = moderationPermission.isSuccess && moderationPermission.data.read;
  const list = usePendingReviews(filters, readGranted);
  const listForbidden = isReviewForbidden(list.error);
  const canRead = readGranted && !listForbidden;
  const canWrite = canRead && moderationPermission.data?.write === true;
  const setSidebarOpen = useUiStore((store) => store.setSidebarOpen);
  const queryClient = useQueryClient();
  const moderation = useModerateReview();
  const isModerating = isSubmitting || bulkProgress !== null;
  const selected = list.isSuccess && canWrite
    ? list.data.items.filter((item) =>
        rowSelection[item.id] && item.status === 'PENDING'
        && resolveSoftDeleteState(item, filters.deletedState) === false,
      ).map(({ id, productName, customerName }) => ({ id, productName, customerName }))
    : [];

  useLayoutEffect(() => {
    activeWrite.current = canWrite;
    return () => { activeWrite.current = false; };
  }, [canWrite]);

  useEffect(() => {
    if (!canWrite) setRowSelection({});
    if (!canRead) {
      setBulkResults([]);
      setRejectId(undefined);
      setConflictId(undefined);
    }
  }, [canRead, canWrite]);

  useEffect(() => {
    if (reviewId) {
      lastReviewId.current = reviewId;
      if (window.matchMedia('(max-width: 1023px)').matches) setSidebarOpen(false);
      return;
    }
    const closedId = lastReviewId.current;
    if (!closedId) return;
    lastReviewId.current = undefined;
    setRejectId(undefined);
    setConflictId(undefined);
    const frame = requestAnimationFrame(() => {
      const trigger = document.getElementById(`review-row-${closedId}`);
      // Existing drawer/menu focus restoration owns a still-connected trigger.
      if (!listRef.current?.contains(document.activeElement)) {
        (trigger ?? listRef.current)?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [reviewId, setSidebarOpen]);

  function selectReview(id?: string) {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('reviewId', id);
    else next.delete('reviewId');
    setSearchParams(next, { replace: !id, state: id ? 'review-list' : null });
  }

  function openReview(review: Review, reject = false) {
    if (!canRead || actionInFlight.current) return;
    setConflictId(undefined);
    setRejectId(reject ? review.id : undefined);
    // Preserve the row menu as opener when actions are invoked from it.
    if (!listRef.current?.contains(document.activeElement)) {
      document.getElementById(`review-row-${review.id}`)?.focus({ preventScroll: true });
    }
    selectReview(review.id);
  }

  function closeReview() {
    setRejectId(undefined);
    setConflictId(undefined);
    if (navigationState === 'review-list') navigate(-1);
    else selectReview();
  }

  function refreshReviews() {
    return queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all });
  }

  function stillAuthorized() {
    return activeWrite.current && getReviewActorKey(useAuthStore.getState().user) === actorId;
  }

  async function moderateReview(review: Review, request: UpdateReviewStatusRequest) {
    if (!canWrite || review.status !== 'PENDING' || review.isDeleted || actionInFlight.current)
      return;
    actionInFlight.current = true;
    setIsSubmitting(true);
    try {
      await moderation.mutateAsync({ id: review.id, ...request });
      if (request.status === 'REJECTED') setRejectId(undefined);
      toast.success(request.status === 'APPROVED' ? 'Đã duyệt đánh giá.' : 'Đã từ chối đánh giá.');
      await refreshReviews();
    } catch (error) {
      if (isReviewConflict(error)) {
        setRejectId(undefined);
        setConflictId(review.id);
        if (reviewId !== review.id) selectReview(review.id);
        await refreshReviews();
      } else if (isReviewForbidden(error)) {
        toast.warning('Bạn không có quyền kiểm duyệt đánh giá này.');
        await refreshReviews();
      } else {
        toast.error('Chưa xác nhận được kết quả kiểm duyệt. Hãy xem lại trạng thái trước khi thử lại.');
        await refreshReviews();
      }
    } finally {
      actionInFlight.current = false;
      setIsSubmitting(false);
    }
  }

  async function approveSelected(targets: ApprovalTarget[], retry = false) {
    if (!canWrite || targets.length === 0 || actionInFlight.current) return;
    actionInFlight.current = true;
    const total = targets.length;
    const focusFallback = document.activeElement instanceof HTMLElement
      && listRef.current?.contains(document.activeElement);

    setBulkProgress({ done: 0, total });
    try {
      const results = await approveReviewBatch({
        targets,
        checkCurrent: retry ? (id) => reviewService.getById(id) : undefined,
        approve: (id) => moderation.mutateAsync({ id, status: 'APPROVED' }),
        shouldContinue: stillAuthorized,
        onProgress: (done) => setBulkProgress({ done, total }),
      });
      const byId = new Map(results.map((result) => [result.id, result]));
      if (getReviewActorKey(useAuthStore.getState().user) === actorId) {
        setBulkResults((previous) => retry
          ? previous.map((result) => byId.get(result.id) ?? result)
          : results);
      }
      await refreshReviews();
    } finally {
      setRowSelection({});
      setBulkProgress(null);
      actionInFlight.current = false;
      if (focusFallback && document.activeElement === document.body) {
        listRef.current?.focus({ preventScroll: true });
      }
    }
  }

  return (
    <AdminLayout>
      <div ref={listRef} role="region" aria-label="Kiểm duyệt đánh giá" tabIndex={-1}
        className="min-w-0 space-y-4 rounded-sm focus:outline-none focus:ring-2 focus:ring-primary-500">
        <PageHeader title="Đánh giá" description="Xem nội dung, kiểm duyệt phản hồi và tệp từ khách hàng." />
        {moderationPermission.isPending ? (
          <SkeletonTable rows={8} />
        ) : !canRead ? (
          <ErrorCard
            className="rounded-md border border-line bg-surface"
            message={moderationPermission.isError
              ? 'Không thể kiểm tra quyền xem đánh giá.'
              : 'Bạn không có quyền xem đánh giá.'}
            onRetry={moderationPermission.isError || listForbidden ? () => void refreshReviews() : undefined}
          />
        ) : (
          <ReviewTable
            data={list.data} isLoading={list.isLoading} isError={list.isError} onRetry={() => void list.refetch()}
            filters={filters}
            onFiltersChange={(updates) => {
              if (actionInFlight.current) return;
              setRowSelection({});
              setFilters(updates);
            }}
            rowSelection={rowSelection} onRowSelectionChange={setRowSelection} activeRowId={reviewId}
            onOpen={openReview} onApprove={(review) => void moderateReview(review, { status: 'APPROVED' })}
            onReject={(review) => openReview(review, true)}
            canWrite={canWrite} isModerating={isModerating}
            batchControls={!reviewId && (
              <BulkApproveBar selectedCount={selected.length} progress={bulkProgress} results={bulkResults}
                canRetry={canWrite} onApproveAll={() => void approveSelected(selected)}
                onClearSelection={() => setRowSelection({})}
                onRetry={() => void approveSelected(retryableApprovals(bulkResults), true)}
                onDismiss={() => setBulkResults([])}
              />
            )}
          />
        )}
      </div>

      {reviewId && canRead && (
        <ReviewDrawer key={reviewId} id={reviewId} onClose={closeReview}
          canWrite={canWrite} isModerating={isModerating} hasConflict={conflictId === reviewId}
          isRejecting={rejectId === reviewId}
          rejectionError={rejectId === reviewId && moderation.variables?.id === reviewId && moderation.error instanceof AppError
            && moderation.error.fieldErrors?.some(({ field }) => field === 'adminNote')
            ? 'Lý do từ chối phải từ 10 đến 500 ký tự.'
            : undefined}
          onStartReject={() => { moderation.reset(); setRejectId(reviewId); }}
          onCancelReject={() => setRejectId(undefined)}
          onModerate={(review, request) => void moderateReview(review, request)}
        />
      )}
    </AdminLayout>
  );
}
