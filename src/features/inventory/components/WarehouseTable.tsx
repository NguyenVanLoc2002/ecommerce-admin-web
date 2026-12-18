import { useMemo } from 'react';
import { Plus, Warehouse as WarehouseIcon } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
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

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

interface WarehouseTableProps {
  data: Warehouse[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: WarehouseListParams;
  onFiltersChange: (updates: Partial<WarehouseListParams>) => void;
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
        cell: ({ row }) => (
          <button type="button" className="text-left text-sm font-semibold text-primary-700 hover:underline" onClick={() => onDetail(row.original)}>{row.original.name}</button>
        ),
      },
      {
        id: 'code',
        header: 'Mã kho',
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
          <StatusBadge type="entity" status={row.original.status} />
        ),
      },
      {
        id: 'createdAt',
        header: 'Ngày tạo',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-gray-500">
            {formatDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        className: 'w-12',
        cell: ({ row }) => (
          !canWrite || row.original.isDeleted
            ? null
            : <WarehouseRowActions warehouse={row.original} onEdit={onEdit} />
        ),
      },
    ],
    [canWrite, onDetail, onEdit],
  );

  if (isLoading) return <SkeletonTable rows={6} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        filters={
          <>
            <Select
              options={STATUS_FILTER_OPTIONS}
              value={filters.status ?? ''}
              onChange={(e) => onFiltersChange({ status: (e.target.value || undefined) as EntityStatus | undefined })}
              className="h-9 w-36 text-sm"
            />
            <SoftDeleteFilter
              value={filters.deletedState ?? SoftDeleteState.ACTIVE}
              onChange={(deletedState) => onFiltersChange({ deletedState })}
              className="h-9 w-32 text-sm"
            />
          </>
        }
        actions={canWrite ? (
          <Button size="sm" onClick={onCreateNew} leftIcon={<Plus className="h-4 w-4" />}>
            Add Warehouse
          </Button>
        ) : undefined}
      />

      <DataTable
        data={data ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        emptyState={
          <EmptyState
            icon={<WarehouseIcon className="h-10 w-10" />}
            title={
              filters.deletedState === SoftDeleteState.DELETED
                ? 'Chưa có kho đã xóa'
                : filters.deletedState === SoftDeleteState.ALL
                  ? 'Chưa có kho'
                  : 'Chưa có kho hoạt động'
            }
            action={canWrite ? { label: 'Tạo kho', onClick: onCreateNew } : undefined}
          />
        }
      />
    </div>
  );
}
