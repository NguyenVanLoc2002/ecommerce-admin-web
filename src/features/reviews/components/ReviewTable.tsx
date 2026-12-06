import { Star } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { Select } from '@/shared/components/ui/Select';
import { SoftDeleteFilter } from '@/shared/components/ui/SoftDeleteFilter';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import type { ColumnDef, RowSelectionState } from '@/shared/components/table/types';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import type { Review, ReviewListParams } from '../types/review.types';
import { ReviewListMedia } from './ReviewListMedia';
import { ReviewRowActions } from './ReviewRowActions';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
] as const;

const RATING_OPTIONS = [
  { value: '', label: 'All ratings' },
  { value: '1', label: '1+' },
  { value: '2', label: '2+' },
  { value: '3', label: '3+' },
  { value: '4', label: '4+' },
  { value: '5', label: '5 only' },
];

interface ReviewTableProps {
  data: PaginatedResponse<Review> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: ReviewListParams;
  onFiltersChange: (updates: Partial<ReviewListParams>) => void;
  rowSelection: RowSelectionState;
  onRowSelectionChange: (selection: RowSelectionState) => void;
  activeRowId?: string;
  onOpen: (review: Review) => void;
  onApprove: (review: Review) => void;
  onReject: (review: Review) => void;
  canWrite: boolean;
  isModerating: boolean;
}

export function ReviewTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  rowSelection,
  onRowSelectionChange,
  activeRowId,
  onOpen,
  onApprove,
  onReject,
  canWrite,
  isModerating,
}: ReviewTableProps) {
  const items = data?.items ?? [];
  const canModerate = (review: Review) =>
    review.status === 'PENDING' && resolveSoftDeleteState(review, filters.deletedState) !== true;
  const selectable = items.filter((review) => canModerate(review));
  const allSelected = selectable.length > 0 && selectable.every(({ id }) => rowSelection[id]);

  const getBadges = (review: Review) => (
    <div className="flex flex-wrap gap-1.5">
      <StatusBadge type="review" status={review.status} />
      <StatusBadge
        type="soft-delete"
        status={resolveSoftDeleteState(review, filters.deletedState)}
      />
    </div>
  );
  const columns: ColumnDef<Review>[] = [
    {
      id: 'selection',
      headerClassName: 'w-11 p-0',
      className: 'p-0',
      header: () => (
        <label className="inline-flex size-10 items-center justify-center">
          <input
            ref={(input) => {
              if (input)
                input.indeterminate = !allSelected && selectable.some(({ id }) => rowSelection[id]);
            }}
            type="checkbox"
            aria-label="Select all pending reviews"
            className="size-4 accent-primary-600"
            checked={allSelected}
            disabled={isModerating}
            onChange={(event) =>
              onRowSelectionChange(
                event.target.checked
                  ? Object.fromEntries(selectable.map(({ id }) => [id, true]))
                  : {},
              )
            }
          />
        </label>
      ),
      cell: ({ row: { original: review } }) =>
        review.status === 'PENDING' &&
        !review.isDeleted && (
          <label
            className="inline-flex size-10 items-center justify-center"
            onClick={(event) => event.stopPropagation()}
          >
            <input
              type="checkbox"
              aria-label={`Select review by ${review.customerName}`}
              className="size-4 accent-primary-600"
              checked={Boolean(rowSelection[review.id])}
              disabled={isModerating}
              onChange={(event) =>
                onRowSelectionChange({ ...rowSelection, [review.id]: event.target.checked })
              }
            />
          </label>
        ),
    },
    {
      id: 'summary',
      header: 'Review',
      headerClassName: 'px-2 xl:px-4',
      className: 'px-2 xl:px-4',
      cell: ({ row: { original: review } }) => (
        <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
          <button
            id={`review-row-${review.id}`}
            type="button"
            aria-label={`Open review by ${review.customerName}`}
            aria-haspopup="dialog"
            className="flex min-h-9 w-full scroll-mt-20 items-center rounded text-left text-sm font-semibold text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 xl:min-h-0"
            onClick={(event) => {
              event.stopPropagation();
              onOpen(review);
            }}
          >
            <span className="line-clamp-2">{review.customerName}</span>
          </button>
          <p className="line-clamp-2 text-sm text-gray-700">
            {review.productName}
            <span className="text-gray-500">
              {' · '}
              {review.variantName ?? review.sku ?? 'Variant not specified'}
            </span>
          </p>
          <p className="line-clamp-2 text-sm text-gray-600">
            {review.comment?.trim() ? review.comment : 'No comment provided.'}
          </p>
          {resolveSoftDeleteState(review, filters.deletedState) !== true && (
            <ReviewListMedia review={review} />
          )}
          <div className="space-y-1.5 pt-1 xl:hidden">
            <p className="text-xs text-gray-600">
              {review.rating}/5 <span aria-hidden>·</span> {formatDateTime(review.createdAt)}
            </p>
            {getBadges(review)}
          </div>
        </div>
      ),
    },
    {
      id: 'rating',
      header: 'Rating',
      headerClassName: 'hidden xl:table-cell xl:w-24',
      className: 'hidden xl:table-cell',
      cell: ({ row: { original: review } }) => (
        <span className="inline-flex items-center gap-1.5">
          <Star aria-hidden className="size-4 fill-warning-400 text-warning-500" /> {review.rating}
          /5
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      headerClassName: 'hidden xl:table-cell xl:w-44',
      className: 'hidden xl:table-cell',
      cell: ({ row: { original: review } }) => getBadges(review),
    },
    {
      id: 'created',
      header: 'Submitted',
      headerClassName: 'hidden xl:table-cell xl:w-44',
      className: 'hidden xl:table-cell',
      cell: ({ row: { original: review } }) => formatDateTime(review.createdAt),
    },
    {
      id: 'actions',
      header: 'Moderate',
      headerClassName: 'w-24 px-1 xl:w-28 xl:px-4',
      className: 'px-1 xl:px-4',
      cell: ({ row: { original: review } }) =>
        review.status === 'PENDING' &&
        !review.isDeleted && (
          <ReviewRowActions
            review={review}
            disabled={!canWrite || isModerating}
            onApprove={onApprove}
            onReject={onReject}
          />
        ),
    },
  ];

  if (!canWrite || selectable.length === 0) columns.shift();

  const currentStatus = filters.status ?? 'PENDING';

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex max-w-full flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={currentStatus === option.value}
              onClick={() => onFiltersChange({ status: option.value, page: 0 })}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                currentStatus === option.value
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <Select
          options={RATING_OPTIONS}
          aria-label="Review rating"
          value={filters.minRating != null ? String(filters.minRating) : ''}
          onChange={(event) => {
            const value = event.target.value;
            onFiltersChange({
              minRating: value ? Number(value) : undefined,
              maxRating: value === '5' ? 5 : undefined,
              page: 0,
            });
          }}
          className="w-32 text-xs"
        />

        <SoftDeleteFilter
          value={filters.deletedState ?? SoftDeleteState.ACTIVE}
          onChange={(deletedState) => onFiltersChange({ deletedState, page: 0 })}
          className="w-28 text-xs"
        />
      </div>

      {isLoading ? (
        <SkeletonTable rows={8} />
      ) : isError ? (
        <ErrorCard onRetry={onRetry} />
      ) : (
        <DataTable
          className="[&>table]:w-full [&>table]:table-fixed"
          data={items}
          columns={columns}
          getRowId={(review) => review.id}
          rowSelection={rowSelection}
          activeRowId={activeRowId}
          onRowClick={onOpen}
          emptyState={
            <EmptyState
              icon={<Star className="h-10 w-10" />}
              title={`No ${filters.deletedState === SoftDeleteState.DELETED ? 'deleted ' : ''}${currentStatus.toLowerCase()} reviews`}
            />
          }
        />
      )}

      {data && data.totalPages > 1 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page })}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}
