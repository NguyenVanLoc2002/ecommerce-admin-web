import { useMemo } from 'react';
import { Plus, Warehouse as WarehouseIcon } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { SoftDeleteFilter } from '@/shared/components/ui/SoftDeleteFilter';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDate } from '@/shared/utils/formatDate';
import type { ColumnDef } from '@/shared/components/table/types';
import { SoftDeleteState } from '@/shared/types/api.types';
import type { EntityStatus } from '@/shared/types/enums';
import type { Warehouse, WarehouseListParams } from '../types/inventory.types';
import { WarehouseRowActions } from './WarehouseRowActions';
import { warehouseStatusLabel } from '../utils/warehouseStatus';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

export interface WarehouseViewFilters extends WarehouseListParams {
  keyword?: string;
  page: number;
  size: number;
  sort?: string;
}

const PAGE_SIZES = [10, 20, 50, 100];
const collator = new Intl.Collator('vi-VN', { sensitivity: 'base', numeric: true });
const WAREHOUSE_SORT_FIELDS = ['name', 'code', 'createdAt'] as const;
type WarehouseSortField = (typeof WAREHOUSE_SORT_FIELDS)[number];
function isWarehouseSortField(value: string): value is WarehouseSortField {
  return WAREHOUSE_SORT_FIELDS.some((field) => field === value);
}

interface WarehouseTableProps {
  data: Warehouse[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: WarehouseViewFilters;
  onFiltersChange: (updates: Partial<WarehouseViewFilters>) => void;
  canWrite: boolean;
  onDetail: (warehouse: Warehouse) => void;
  onEdit: (warehouse: Warehouse) => void;
  onCreateNew: () => void;
}

export function WarehouseTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  canWrite,
  onEdit,
  onDetail,
  onCreateNew,
}: WarehouseTableProps) {
  const columns = useMemo<ColumnDef<Warehouse>[]>(
    () => [
      {
        id: 'name',
        header: 'Tên kho',
        enableSorting: true,
        className: 'min-w-40',
        cell: ({ row }) => (
          <button type="button" className="text-left text-sm font-semibold text-primary-700 hover:underline" onClick={() => onDetail(row.original)}>{row.original.name}</button>
        ),
      },
      {
        id: 'code',
        header: 'Mã kho',
        enableSorting: true,
        className: 'whitespace-nowrap',
        cell: ({ row }) => (
          <span className="font-mono text-sm text-gray-700">{row.original.code}</span>
        ),
      },
      {
        id: 'location',
        header: 'Địa chỉ',
        cell: ({ row }) => (
          <span className="text-sm text-gray-500">
            {row.original.location ?? 'Chưa có'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge type="entity" status={row.original.status} label={warehouseStatusLabel(row.original.status)} />
            {row.original.isDeleted && <StatusBadge type="soft-delete" status label="Đã xóa" />}
          </div>
        ),
      },
      {
        id: 'createdAt',
        header: 'Ngày tạo',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-gray-500">
            {formatDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        headerClassName: 'whitespace-nowrap text-right',
        className: 'w-20',
        cell: ({ row }) => (
          !canWrite || row.original.isDeleted
            ? null
            : <WarehouseRowActions warehouse={row.original} onEdit={onEdit} />
        ),
      },
    ],
    [canWrite, onDetail, onEdit],
  );

  const requestedSort = parseSortParam(filters.sort);
  const sort = requestedSort && isWarehouseSortField(requestedSort.column)
    ? requestedSort
    : { column: 'name', direction: 'asc' as const };
  const keyword = filters.keyword?.trim().toLocaleLowerCase('vi-VN') ?? '';
  // Warehouse API returns its entire filtered list, not a server page.
  const matches = (data ?? []).filter((row) =>
    !keyword || [row.name, row.code, row.location].some((value) => value?.toLocaleLowerCase('vi-VN').includes(keyword))
  );
  const sortField = isWarehouseSortField(sort.column) ? sort.column : 'name';
  matches.sort((left, right) => {
    const first = collator.compare(left[sortField], right[sortField]);
    return (sort.direction === 'desc' ? -first : first) || collator.compare(left.id, right.id);
  });
  const size = PAGE_SIZES.includes(filters.size) ? filters.size : 20;
  const totalPages = Math.ceil(matches.length / size);
  const page = Math.max(0, Math.min(Number.isInteger(filters.page) ? filters.page : 0, totalPages - 1));
  const items = matches.slice(page * size, (page + 1) * size);

  if (isLoading) return <SkeletonTable rows={6} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined })}
        searchPlaceholder="Tìm tên, mã hoặc địa chỉ kho…"
        filters={
          <>
            <Select
              options={STATUS_FILTER_OPTIONS}
              aria-label="Trạng thái hoạt động"
              value={filters.status ?? ''}
              onChange={(e) => onFiltersChange({ status: (e.target.value || undefined) as EntityStatus | undefined })}
              className="h-9 w-48 max-w-[min(12rem,75vw)] text-sm"
            />
            <SoftDeleteFilter
              value={filters.deletedState ?? SoftDeleteState.ACTIVE}
              onChange={(deletedState) => onFiltersChange({ deletedState })}
              className="h-9 w-36 max-w-[min(9rem,75vw)] text-sm"
            />
          </>
        }
        actions={canWrite ? (
          <Button size="sm" onClick={onCreateNew} leftIcon={<Plus className="h-4 w-4" />}>
            Tạo kho
          </Button>
        ) : undefined}
      />

      <DataTable
        data={items}
        sort={sort}
        onSortChange={(next) => onFiltersChange({ sort: buildSortParam(next), page: 0 })}
        columns={columns}
        getRowId={(row) => String(row.id)}
        emptyState={
          <EmptyState
            icon={<WarehouseIcon className="h-10 w-10" />}
            title={
              keyword ? 'Không có kho khớp từ khóa'
                : filters.deletedState === SoftDeleteState.DELETED
                ? 'Chưa có kho đã xóa'
                : filters.deletedState === SoftDeleteState.ALL
                  ? 'Chưa có kho'
                  : 'Chưa có kho hoạt động'
            }
            action={keyword
              ? { label: 'Xóa từ khóa', onClick: () => onFiltersChange({ keyword: undefined }) }
              : canWrite ? { label: 'Tạo kho', onClick: onCreateNew } : undefined}
          />
        }
      />
      {matches.length > 0 && (
        <Pagination
          pagination={{ page, size, totalPages, totalItems: matches.length }}
          onPageChange={(page) => onFiltersChange({ page })}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}
