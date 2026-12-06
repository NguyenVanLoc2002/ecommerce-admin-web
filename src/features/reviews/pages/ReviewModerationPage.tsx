import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { queryKeys } from '@/constants/queryKeys';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import type { RowSelectionState } from '@/shared/components/table/types';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { toast, useUiStore } from '@/shared/stores/uiStore';
import { AppError, SoftDeleteState } from '@/shared/types/api.types';
import { BulkApproveBar } from '../components/BulkApproveBar';
import { ReviewDrawer } from '../components/ReviewDrawer';
import { ReviewTable } from '../components/ReviewTable';
import { isReviewConflict, useModerateReview } from '../hooks/useModerateReview';
import { usePendingReviews } from '../hooks/usePendingReviews';
import { useReviewModerationPermission } from '../hooks/useReviewModerationPermission';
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastReviewId = useRef<string>();
  const actionInFlight = useRef(false);
  const moderationPermission = useReviewModerationPermission();
  const canWrite = moderationPermission.isSuccess && moderationPermission.data;
  const setSidebarOpen = useUiStore((store) => store.setSidebarOpen);
  const queryClient = useQueryClient();
  const moderation = useModerateReview();
  const { data, isLoading, isError, refetch } = usePendingReviews(filters);
  const isModerating = isSubmitting || bulkProgress !== null;
  const selectedIds =
    filters.deletedState === SoftDeleteState.DELETED
      ? []
      : (data?.items
          .filter(
            (review) => rowSelection[review.id] && review.status === 'PENDING' && !review.isDeleted,
          )
          .map((review) => review.id) ?? []);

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
      (trigger ?? listRef.current)?.focus();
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
    setConflictId(undefined);
    setRejectId(reject ? review.id : undefined);
    document.getElementById(`review-row-${review.id}`)?.focus({ preventScroll: true });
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

  async function moderateReview(review: Review, request: UpdateReviewStatusRequest) {
    if (!canWrite || review.status !== 'PENDING' || review.isDeleted || actionInFlight.current)
      return;
    actionInFlight.current = true;
    setIsSubmitting(true);
    try {
      await moderation.mutateAsync({ id: review.id, ...request });
      if (request.status === 'REJECTED') setRejectId(undefined);
      toast.success(request.status === 'APPROVED' ? 'Review approved.' : 'Review rejected.');
      await refreshReviews();
    } catch (error) {
      if (isReviewConflict(error)) {
        setRejectId(undefined);
        setConflictId(review.id);
        if (reviewId !== review.id) selectReview(review.id);
        await refreshReviews();
      } else {
        if (error instanceof AppError && error.code === 'FORBIDDEN')
          void moderationPermission.refetch();
        toast.error(error instanceof Error ? error.message : 'Unable to moderate the review.');
      }
    } finally {
      actionInFlight.current = false;
      setIsSubmitting(false);
    }
  }

  async function approveSelected() {
    if (!canWrite || selectedIds.length === 0 || actionInFlight.current) return;
    actionInFlight.current = true;
    const total = selectedIds.length;
    let approved = 0;
    let conflicts = 0;
    let failed = 0;

    setBulkProgress({ done: 0, total });
    try {
      for (const [index, id] of selectedIds.entries()) {
        try {
          await moderation.mutateAsync({ id, status: 'APPROVED' });
          approved++;
        } catch (error) {
          if (isReviewConflict(error)) conflicts++;
          else failed++;
        }
        setBulkProgress({ done: index + 1, total });
      }
      await refreshReviews();
      if (approved) toast.success(`Approved ${approved} of ${total} selected reviews.`);
      if (conflicts) toast.warning(`${conflicts} selected review(s) were already moderated.`);
      if (failed) toast.error(`Could not approve ${failed} selected review(s).`);
    } finally {
      setRowSelection({});
      setBulkProgress(null);
      actionInFlight.current = false;
    }
  }

  return (
    <AdminLayout>
      <div
        ref={listRef}
        role="region"
        aria-label="Review moderation list"
        tabIndex={-1}
        className="min-w-0 space-y-4 rounded-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
      >
        <PageHeader
          title="Review Moderation"
          description="Approve or reject customer reviews before they appear on the storefront."
        />
        {moderationPermission.isError && (
          <ErrorCard
            className="rounded-md border border-gray-200 py-3"
            message="Unable to check your moderation permission."
            onRetry={() => void moderationPermission.refetch()}
          />
        )}
        <ReviewTable
          data={data}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={(updates) => {
            setRowSelection({});
            setFilters(updates);
          }}
          rowSelection={rowSelection}
          onRowSelectionChange={setRowSelection}
          activeRowId={reviewId}
          onOpen={openReview}
          onApprove={(review) => void moderateReview(review, { status: 'APPROVED' })}
          onReject={(review) => openReview(review, true)}
          canWrite={canWrite}
          isModerating={isModerating}
        />
      </div>

      {reviewId && (
        <ReviewDrawer
          key={reviewId}
          id={reviewId}
          onClose={closeReview}
          canWrite={canWrite}
          isModerating={isModerating}
          hasConflict={conflictId === reviewId}
          isRejecting={rejectId === reviewId}
          rejectionError={
            rejectId === reviewId &&
            moderation.variables?.id === reviewId &&
            moderation.error instanceof AppError
              ? moderation.error.fieldErrors?.find(({ field }) => field === 'adminNote')?.message
              : undefined
          }
          onStartReject={() => setRejectId(reviewId)}
          onCancelReject={() => setRejectId(undefined)}
          onModerate={(review, request) => void moderateReview(review, request)}
        />
      )}

      <BulkApproveBar
        selectedCount={canWrite && !reviewId ? selectedIds.length : 0}
        progress={reviewId ? null : bulkProgress}
        onApproveAll={() => void approveSelected()}
        onClearSelection={() => setRowSelection({})}
      />
    </AdminLayout>
  );
}
