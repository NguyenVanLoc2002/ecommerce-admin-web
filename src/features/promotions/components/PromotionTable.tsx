import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal, Tag, X } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Badge } from '@/shared/components/ui/Badge';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import { routes } from '@/constants/routes';
import type { ColumnDef, RowSelectionState, SortState } from '@/shared/components/table/types';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import type { PromotionSummary, PromotionListParams } from '../types/promotion.types';
import { PromotionRowActions } from './PromotionRowActions';
import { ACTIVE_OPTIONS, SCOPE_LABELS, displayDiscount, promotionSchedule } from '../lib/promotionPresentation';

interface PromotionTableProps {
  data: PaginatedResponse<PromotionSummary> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => Promise<unknown>;
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
  filters: PromotionListParams;
  onFiltersChange: (updates: Partial<PromotionListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
}

export function PromotionTable({
  data, isLoading, isError, onRetry, canWrite, recheckWrite, filters,
  onFiltersChange, sort, onSortChange, onOpenFilters,
}: PromotionTableProps) {
  const [selection, setSelection] = useState<RowSelectionState>({});
  const items = data?.items ?? [];
  const selected = items.filter((row) => selection[row.id]);
  const isDeleted = (row: PromotionSummary) => resolveSoftDeleteState(row, filters.deletedState);
  const chips = [
    { key: 'scope', label: filters.scope && (SCOPE_LABELS[filters.scope as keyof typeof SCOPE_LABELS] ?? filters.scope) },
    { key: 'active', label: filters.active === undefined ? '' : filters.active ? 'Bật' : 'Tắt' },
    { key: 'dateFrom', label: filters.dateFrom && `Bắt đầu từ ${formatDate(filters.dateFrom)}` },
    { key: 'dateTo', label: filters.dateTo && `Kết thúc đến ${formatDate(filters.dateTo)}` },
    { key: 'deletedState', label: filters.deletedState === SoftDeleteState.DELETED ? 'Đã xóa'
      : filters.deletedState === SoftDeleteState.ALL ? 'Tất cả bản ghi' : '' },
  ] as const;
  const hasActiveFilters = Boolean(filters.name || chips.some((chip) => chip.label));

  const columns = useMemo<ColumnDef<PromotionSummary>[]>(() => [
    { id: 'select', header: '' },
    {
      id: 'name', header: 'Khuyến mãi', enableSorting: true, className: 'min-w-[10rem]',
      cell: ({ row }) => (
        <div className="max-w-[22rem]">
          {resolveSoftDeleteState(row.original, filters.deletedState) === false
            ? <Link to={routes.promotions.edit(row.original.id)} className="font-semibold text-primary-700 hover:underline [overflow-wrap:anywhere]">{row.original.name}</Link>
            : <span className="font-semibold [overflow-wrap:anywhere]">{row.original.name}</span>}
          <p className="text-xs text-muted">{SCOPE_LABELS[row.original.scope] ?? row.original.scope}</p>
        </div>
      ),
    },
    {
      id: 'discount', header: 'Mức giảm', className: 'whitespace-nowrap tabular-nums',
      cell: ({ row }) => <>
        <span className="font-semibold">{displayDiscount(row.original.discountType, row.original.discountValue)}</span>
        {row.original.discountType === 'PERCENTAGE' && row.original.maxDiscountAmount != null &&
          <p className="text-xs text-muted">Tối đa {formatMoney(row.original.maxDiscountAmount)}</p>}
        {row.original.minimumOrderAmount != null &&
          <p className="text-xs text-muted">Đơn từ {formatMoney(row.original.minimumOrderAmount)}</p>}
      </>,
    },
    {
      id: 'startDate', header: 'Hiệu lực', enableSorting: true, className: 'whitespace-nowrap text-xs tabular-nums',
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <div aria-label={`Bắt đầu ${formatDateTime(row.original.startDate)}`}>{formatDateTime(row.original.startDate)}</div>
          <div aria-label={`Kết thúc ${formatDateTime(row.original.endDate)}`}>{formatDateTime(row.original.endDate)}</div>
          {resolveSoftDeleteState(row.original, filters.deletedState) === false && promotionSchedule(row.original) &&
            <p className="text-muted" title="Theo cấu hình; điều kiện thực tế do máy chủ đánh giá lúc thanh toán.">{promotionSchedule(row.original)}</p>}
        </div>
      ),
    },
    {
      id: 'record', header: 'Bản ghi', className: 'whitespace-nowrap',
      cell: ({ row }) => <StatusBadge type="soft-delete" status={resolveSoftDeleteState(row.original, filters.deletedState)} />,
    },
    {
      id: 'usageCount', header: 'Đã dùng', className: 'whitespace-nowrap tabular-nums',
      cell: ({ row }) => <>{row.original.usageCount} / {row.original.usageLimit ?? '∞'}</>,
    },
    {
      id: 'active', header: 'Bật/tắt',
      cell: ({ row }) => <Badge dot variant={row.original.active ? 'success' : 'default'}>{row.original.active ? 'Bật' : 'Tắt'}</Badge>,
    },
    {
      id: 'actions', header: 'Thao tác', headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => resolveSoftDeleteState(row.original, filters.deletedState) === false
        ? <PromotionRowActions promotion={row.original} canWrite={canWrite} recheckWrite={recheckWrite} onReload={onRetry} />
        : <span className="text-muted">—</span>,
    },
  ], [filters.deletedState, canWrite, recheckWrite, onRetry]);


  return (
    <section className="min-w-0 rounded-xl border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-3 text-base font-semibold">Danh sách khuyến mãi</h2>
      <div className="min-w-0 space-y-2 px-4 py-3">
        <TableToolbar searchValue={filters.name ?? ''}
          onSearchChange={(name) => onFiltersChange({ name: name || undefined, page: 0 })} searchPlaceholder="Tìm tên khuyến mãi"
          actions={
            <>
              <Select className="w-24" aria-label="Lọc trạng thái bật/tắt" options={ACTIVE_OPTIONS}
                value={filters.active === undefined ? '' : String(filters.active)}
                onChange={(event) => onFiltersChange({ active: event.target.value ? event.target.value === 'true' : undefined, page: 0 })} />
              <Button type="button" variant="secondary" size="sm" onClick={onOpenFilters} leftIcon={<SlidersHorizontal className="h-4 w-4" />}>Bộ lọc</Button>
            </>
          } />
        {chips.some((chip) => chip.label) && (
          <div className="flex flex-wrap gap-2">
            {chips.map(({ key, label }) => label && (
              <button key={key} type="button"
                className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-1 text-xs text-primary-700"
                aria-label={`Bỏ bộ lọc ${label}`}
                onClick={() => onFiltersChange({ [key]: key === 'deletedState' ? SoftDeleteState.ACTIVE : undefined, page: 0 })}>
                {label}<X aria-hidden className="h-3 w-3" />
              </button>
            ))}
          </div>
        )}
        {!isError && !isLoading && selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-primary-50 px-3 py-2 text-sm">
            <span>Đã chọn {selected.length}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelection({})}>Bỏ chọn</Button>
            {selected.length === 1 && isDeleted(selected[0]) === false && (
              <Link to={routes.promotions.edit(selected[0].id)} className="rounded px-2 font-medium text-primary-700 hover:underline">Mở bản ghi</Link>
            )}
          </div>
        )}
      </div>
      {isLoading && <SkeletonTable rows={6} />}
      {isError && <ErrorCard message="Không thể tải danh sách khuyến mãi. Tài khoản có thể không còn quyền truy cập."
        onRetry={() => void onRetry()} />}
      {!isError && !isLoading && <div role="region" tabIndex={0} aria-label="Bảng khuyến mãi" className="min-w-0 focus-visible:outline-primary-500">
        <DataTable columns={columns} data={items} getRowId={(row) => row.id} sort={sort} onSortChange={onSortChange}
          rowSelection={selection} onRowSelectionChange={setSelection} className="rounded-none border-x-0"
          emptyState={<EmptyState icon={<Tag className="h-8 w-8" />}
            title={hasActiveFilters ? 'Không có kết quả phù hợp' : 'Chưa có khuyến mãi'}
            message={hasActiveFilters ? 'Đổi từ khóa hoặc bộ lọc để tìm lại.' : 'Khuyến mãi sẽ xuất hiện tại đây.'} />} />
      </div>}
      {!isError && !isLoading && data && <Pagination pagination={data} onPageChange={(page) => onFiltersChange({ page })}
        onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })} />}
    </section>
  );
}
