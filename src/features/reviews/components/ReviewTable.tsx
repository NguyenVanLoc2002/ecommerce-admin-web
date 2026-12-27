import { useState, type ReactNode } from 'react';
import { Filter, Star } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { SoftDeleteFilter } from '@/shared/components/ui/SoftDeleteFilter';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { ColumnDef, RowSelectionState } from '@/shared/components/table/types';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import type { Review, ReviewListParams } from '../types/review.types';
import { ReviewFiltersDrawer } from './ReviewFiltersDrawer';
import { ReviewListMedia } from './ReviewListMedia';
import { ReviewRowActions } from './ReviewRowActions';
import { reviewStatusOptions } from '../utils/reviewStatuses';
import { ReviewStatusBadge } from './ReviewStatusBadge';

const compactCell = 'hidden xl:table-cell';
const customerNameClass = 'line-clamp-2 [overflow-wrap:anywhere]';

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
  batchControls?: ReactNode;
}

export function ReviewTable({
  data, isLoading, isError, onRetry, filters, onFiltersChange, rowSelection, onRowSelectionChange,
  activeRowId, onOpen, onApprove, onReject, canWrite, isModerating, batchControls,
}: ReviewTableProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const items = data?.items ?? [];
  const canModerate = (review: Review) =>
    review.status === 'PENDING' && resolveSoftDeleteState(review, filters.deletedState) === false;
  const selectable = items.filter(canModerate);
  const allSelected = selectable.length > 0 && selectable.every(({ id }) => rowSelection[id]);
  const currentStatus = filters.status ?? 'PENDING';
  const extraFilters = Number(Boolean(filters.productId)) + Number(Boolean(filters.customerId))
    + Number(filters.minRating != null || filters.maxRating != null);
  const getBadges = (review: Review) => (
    <div className="flex flex-wrap gap-1.5">
      <ReviewStatusBadge status={review.status} />
      {filters.deletedState !== SoftDeleteState.ACTIVE && (
        <StatusBadge type="soft-delete" status={resolveSoftDeleteState(review, filters.deletedState)} />
      )}
    </div>
  );
  const product = (review: Review) => (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <p className={`font-medium text-gray-900 ${customerNameClass}`}>{review.productName}</p>
      <p className={`text-xs text-gray-600 ${customerNameClass}`}>
        {[review.variantName, review.sku].filter(Boolean).join(' · ') || 'Chưa rõ biến thể'}
      </p>
    </div>
  );
  const comment = (review: Review) => (
    <>
      <p className="line-clamp-2 text-sm text-gray-700 [overflow-wrap:anywhere]">
        {review.comment?.trim() || 'Không có nội dung.'}
      </p>
      {resolveSoftDeleteState(review, filters.deletedState) === false && <ReviewListMedia review={review} />}
    </>
  );

  const columns: ColumnDef<Review>[] = [
    {
      id: 'selection',
      headerClassName: 'w-10 p-0',
      className: 'p-0',
      header: () => (
        <label className="inline-flex size-10 items-center justify-center">
          <input
            ref={(input) => {
              if (input) input.indeterminate = !allSelected && selectable.some(({ id }) => rowSelection[id]);
            }}
            type="checkbox" aria-label="Chọn tất cả đánh giá chờ duyệt"
            className="size-4 accent-primary-600" checked={allSelected} disabled={isModerating}
            onChange={(event) => onRowSelectionChange(event.target.checked
              ? Object.fromEntries(selectable.map(({ id }) => [id, true])) : {})}
          />
        </label>
      ),
      cell: ({ row: { original: review } }) => canModerate(review) && (
        <label className="inline-flex size-10 items-center justify-center" onClick={(event) => event.stopPropagation()}>
          <input type="checkbox" aria-label={`Chọn đánh giá của ${review.customerName}`}
            className="size-4 accent-primary-600" checked={Boolean(rowSelection[review.id])}
            disabled={isModerating} onChange={(event) => onRowSelectionChange({
              ...rowSelection, [review.id]: event.target.checked,
            })}
          />
        </label>
      ),
    },
    {
      id: 'rating', header: 'Đánh giá', enableSorting: true,
      headerClassName: `${compactCell} w-[9%] px-2`, className: `${compactCell} px-2`,
      cell: ({ row: { original: review } }) => (
        <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold tabular-nums">
          <Star aria-hidden className="size-3.5 fill-warning-400 text-warning-600" />{review.rating}/5
        </span>
      ),
    },
    {
      id: 'product', header: 'Sản phẩm / SKU',
      headerClassName: `${compactCell} w-[18%] px-2`, className: `${compactCell} px-2`,
      cell: ({ row }) => product(row.original),
    },
    {
      id: 'customer', header: 'Khách hàng',
      headerClassName: 'px-2 xl:w-[18%]', className: 'px-2',
      cell: ({ row: { original: review } }) => {
        const initials = review.customerName.trim().split(/\s+/u).filter(Boolean).slice(0, 2)
          .map((part) => Array.from(part)[0]?.toLocaleUpperCase('vi-VN')).join('');
        return (
          <div className="min-w-0 space-y-1.5">
            <button id={`review-row-${review.id}`} type="button"
              aria-label={`Mở đánh giá của ${review.customerName}`} aria-haspopup="dialog"
              className="flex min-h-9 w-full scroll-mt-20 items-center gap-2 rounded text-left text-sm font-semibold text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              onClick={(event) => { event.stopPropagation(); onOpen(review); }}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-50 text-xs" aria-hidden>{initials || '—'}</span>
              <span className={customerNameClass}>{review.customerName}</span>
            </button>
            <div className="space-y-1.5 xl:hidden">
              {product(review)}
              {comment(review)}
              <p className="text-xs text-gray-600">{review.rating}/5 <span aria-hidden>·</span> {formatDateTime(review.createdAt)}</p>
              {getBadges(review)}
            </div>
          </div>
        );
      },
    },
    {
      id: 'comment', header: 'Nội dung',
      headerClassName: `${compactCell} px-2`, className: `${compactCell} px-2`,
      cell: ({ row }) => comment(row.original),
    },
    {
      id: 'status', header: 'Trạng thái',
      headerClassName: `${compactCell} w-[14%] px-2`, className: `${compactCell} px-2`,
      cell: ({ row }) => getBadges(row.original),
    },
    {
      id: 'createdAt', header: 'Ngày gửi', enableSorting: true,
      headerClassName: `${compactCell} w-[13%] px-2`, className: `${compactCell} px-2 text-xs tabular-nums`,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      id: 'actions', header: () => <span className="sr-only">Thao tác</span>,
      headerClassName: 'w-14 px-1', className: 'px-1 text-center',
      cell: ({ row: { original: review } }) => (
        <ReviewRowActions review={review} onOpen={onOpen}
          onApprove={canWrite && canModerate(review) && !isModerating ? onApprove : undefined}
          onReject={canWrite && canModerate(review) && !isModerating ? onReject : undefined}
        />
      ),
    },
  ];

  if (!canWrite || selectable.length === 0) columns.shift();

  return (
    <section className="min-w-0 rounded-xl border border-line bg-surface" aria-label="Danh sách đánh giá">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="font-semibold text-gray-900">Danh sách đánh giá</h2>
        <Button variant="secondary" size="sm" leftIcon={<Filter className="size-4" />}
          onClick={() => setFiltersOpen(true)} disabled={isModerating}>
          Bộ lọc{extraFilters ? ` (${extraFilters})` : ''}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-2 px-4 py-3 sm:gap-3">
        <label className="block space-y-1 text-xs font-medium text-gray-700">
          <span>Trạng thái đánh giá</span>
          <Select options={reviewStatusOptions} value={currentStatus} disabled={isModerating}
            onChange={(event) => onFiltersChange({ status: event.target.value as ReviewListParams['status'], page: 0 })}
            className="h-9 w-36 text-xs"
          />
        </label>
        <div className="space-y-1 text-xs font-medium text-gray-700">
          <p>Bản ghi</p>
          <SoftDeleteFilter value={filters.deletedState ?? SoftDeleteState.ACTIVE}
            onChange={(deletedState) => onFiltersChange({ deletedState, page: 0 })} className="h-9 w-32 text-xs"
          />
        </div>
      </div>
      {batchControls}
      {isLoading ? <SkeletonTable rows={8} /> : isError ? <ErrorCard onRetry={onRetry} /> : (
        <DataTable className="rounded-none border-x-0 [&>table]:w-full [&>table]:table-fixed"
          data={items} columns={columns} getRowId={(review) => review.id}
          rowSelection={rowSelection} activeRowId={activeRowId} onRowClick={onOpen}
          sort={parseSortParam(filters.sort)}
          onSortChange={(sort) => onFiltersChange({ sort: buildSortParam(sort), page: 0 })}
          emptyState={<EmptyState icon={<Star className="size-10" />} title="Không có đánh giá phù hợp" />}
        />
      )}
      {data && !isError && (data.totalItems > 0 || data.page > 0) && (
        <Pagination pagination={data}
          onPageChange={(page) => onFiltersChange({ page })}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
      {filtersOpen && (
        <ReviewFiltersDrawer filters={filters} onClose={() => setFiltersOpen(false)} onApply={(updates) => {
          onFiltersChange(updates);
          setFiltersOpen(false);
        }} />
      )}
    </section>
  );
}
