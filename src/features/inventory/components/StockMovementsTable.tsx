import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { Activity, Filter } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Badge } from '@/shared/components/ui/Badge';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { Button } from '@/shared/components/ui/Button';
import { MovementVariantFilter } from './MovementVariantFilter';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import { Select } from '@/shared/components/ui/Select';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import type { ColumnDef } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { StockMovement, StockMovementParams, Warehouse } from '../types/inventory.types';
import { StockMovementType } from '@/shared/types/enums';

const MOVEMENT_TYPES = Object.values(StockMovementType);

const movementTypeVariantMap = {
  IMPORT: 'success',
  EXPORT: 'danger',
  ADJUST: 'warning',
  RETURN: 'info',
  RESERVE: 'warning',
  RELEASE: 'info',
} as const;

const movementTypeLabels: Record<string, string> = {
  IMPORT: 'Nhập kho',
  EXPORT: 'Xuất kho',
  ADJUST: 'Điều chỉnh',
  RETURN: 'Hoàn kho',
  RESERVE: 'Giữ tồn',
  RELEASE: 'Nhả giữ tồn',
};

function movementTypeLabel(type: string) {
  return movementTypeLabels[type] ?? 'Loại biến động chưa xác định';
}

const MOVEMENT_TYPE_OPTIONS = [
  { value: '', label: 'Tất cả loại' },
  ...MOVEMENT_TYPES.map((type) => ({ value: type, label: movementTypeLabel(type) })),
];

function onHandDelta(movement: StockMovement): number | null {
  switch (movement.movementType) {
    case 'IMPORT':
    case 'RETURN':
    case 'ADJUST':
      return movement.quantity;
    case 'EXPORT':
      return movement.quantity === null ? null : -Math.abs(movement.quantity);
    case 'RESERVE':
    case 'RELEASE':
      return 0;
    default:
      return movement.beforeOnHand === null || movement.afterOnHand === null
        ? null
        : movement.afterOnHand - movement.beforeOnHand;
  }
}

function hasInconsistentOnHandBalance(movement: StockMovement, change: number | null) {
  const { beforeOnHand, afterOnHand } = movement;
  return (
    change !== null &&
    beforeOnHand !== null &&
    afterOnHand !== null &&
    afterOnHand - beforeOnHand !== change
  );
}

function BalanceChange({ before, after }: { before: number | null; after: number | null }) {
  return (
    <span className="whitespace-nowrap">
      {before ?? '—'} → {after ?? '—'}
    </span>
  );
}

interface StockMovementsTableProps {
  data: PaginatedResponse<StockMovement> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: StockMovementParams;
  onFiltersChange: (updates: Partial<StockMovementParams>) => void;
  warehouses: Warehouse[];
  onReset?: () => void;
}

export function StockMovementsTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  warehouses,
  onReset,
}: StockMovementsTableProps) {
  const canReadOrders = usePermission('orders', 'read');
  const [variantFilterOpen, setVariantFilterOpen] = useState(false);
  const variantLabel = data?.items.find(({ variantId }) => variantId === filters.variantId)?.sku;
  const hasFilters = Boolean(filters.warehouseId || filters.variantId || filters.movementType);
  const warehouseOptions = [
    { value: '', label: 'Tất cả kho' },
    ...warehouses.map((warehouse) => ({ value: String(warehouse.id), label: warehouse.name })),
  ];

  const columns = useMemo<ColumnDef<StockMovement>[]>(
    () => [
      {
        id: 'createdAt',
        enableSorting: true,
        header: 'Thời điểm',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-gray-500">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'variant',
        header: 'SKU / Biến thể',
        className: 'min-w-40',
        cell: ({ row }) => {
          const primaryLabel = row.original.variantName || row.original.sku || 'Không rõ biến thể';
          const secondaryLabel =
            row.original.variantName && row.original.sku ? row.original.sku : null;

          return (
            <div>
              <p className="text-sm font-medium text-gray-900">{primaryLabel}</p>
              <div className="mt-0.5 flex items-center gap-2">
                {secondaryLabel && (
                  <p className="whitespace-nowrap font-mono text-xs text-gray-600">{secondaryLabel}</p>
                )}
                {!row.original.variantName && row.original.variantId && (
                  <CopyValueButton
                    value={row.original.variantId}
                    label="Sao chép ID"
                    copiedLabel="Đã sao chép"
                    className="px-0 py-0 text-[11px] text-gray-400 hover:bg-transparent hover:text-gray-600"
                  />
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'warehouse',
        header: 'Kho',
        className: 'min-w-36',
        cell: ({ row }) => {
          const hasWarehouseName = Boolean(row.original.warehouseName);
          return (
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">
                {row.original.warehouseName || 'Không rõ kho'}
              </span>
              {!hasWarehouseName && row.original.warehouseId && (
                <CopyValueButton
                  value={row.original.warehouseId}
                  label="Sao chép ID"
                    copiedLabel="Đã sao chép"
                  className="px-0 py-0 text-[11px] text-gray-400 hover:bg-transparent hover:text-gray-600"
                />
              )}
            </div>
          );
        },
      },
      {
        id: 'type',
        header: 'Loại biến động',
        cell: ({ row }) => (
          <Badge variant={resolveMovementTypeVariant(row.original.movementType)}>
            {movementTypeLabel(row.original.movementType)}
          </Badge>
        ),
      },
      {
        id: 'beforeOnHand',
        header: 'Tồn trước',
        headerClassName: 'whitespace-nowrap text-right',
        className: 'text-right tabular-nums',
        cell: ({ row: { original } }) => original.beforeOnHand ?? '—',
      },
      {
        id: 'quantity',
        header: 'Chênh lệch',
        headerClassName: 'whitespace-nowrap text-right',
        className: 'text-right tabular-nums',
        cell: ({ row }) => {
          const movement = row.original;
          const reservedChanged = movement.movementType === 'RESERVE' || movement.movementType === 'RELEASE';
          const change = reservedChanged
            ? (movement.beforeReserved !== null && movement.afterReserved !== null
                ? movement.afterReserved - movement.beforeReserved
                : null)
            : onHandDelta(movement);
          return (
            <div className="whitespace-nowrap">
              <p className="text-xs text-gray-500">{reservedChanged ? 'Giữ tồn' : 'Tồn thực tế'}</p>
              <span className="font-semibold">
                {change === null ? '—' : change > 0 ? `+${change}` : change}
              </span>
            </div>
          );
        },
      },
      {
        id: 'afterOnHand',
        header: 'Tồn sau',
        headerClassName: 'whitespace-nowrap text-right',
        className: 'text-right tabular-nums',
        cell: ({ row: { original } }) => (
          <>
            {original.afterOnHand ?? '—'}
            {hasInconsistentOnHandBalance(original, onHandDelta(original)) && (
              <p className="min-w-36 text-xs text-warning-700">Số liệu tại thời điểm lập bản ghi không khớp</p>
            )}
          </>
        ),
      },
      {
        id: 'balances',
        header: 'Giữ / Khả dụng',
        className: 'tabular-nums',
        cell: ({ row: { original } }) => (
          <div className="whitespace-nowrap text-xs">
            <p>Giữ <BalanceChange before={original.beforeReserved} after={original.afterReserved} /></p>
            <p>Khả dụng <BalanceChange before={original.beforeAvailable} after={original.afterAvailable} /></p>
          </div>
        ),
      },
      {
        id: 'note',
        header: 'Ghi chú / Tham chiếu',
        cell: ({ row }) => (
          <div className="min-w-40 max-w-56 break-words text-xs text-gray-600">
            <p>{row.original.note ?? '—'}</p>
            {row.original.referenceId && (
              <div className="mt-1">
                {row.original.referenceType === 'ORDER' && canReadOrders ? (
                  <Link className="text-primary-700 hover:underline" to={`${routes.orders.list}?keyword=${encodeURIComponent(row.original.referenceId)}`}>
                    Đơn <span className="break-all font-mono">{row.original.referenceId}</span>
                  </Link>
                ) : <span>{row.original.referenceType ?? 'Tham chiếu'} </span>}
                <CopyValueButton value={row.original.referenceId} label="Sao chép mã tham chiếu" copiedLabel="Đã sao chép" />
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'by',
        header: 'Người thực hiện',
        className: 'whitespace-nowrap',
        cell: ({ row }) => <span className="text-xs text-gray-600">{row.original.createdBy || '—'}</span>,
      },
    ],
    [canReadOrders],
  );

  if (isLoading) return <SkeletonTable rows={8} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        filters={
          <>
            <Select
              aria-label="Kho"
              options={warehouseOptions}
              value={String(filters.warehouseId ?? '')}
              onChange={(event) =>
                onFiltersChange({
                  warehouseId: event.target.value || undefined,
                })
              }
              className="h-9 w-44 text-sm"
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Filter className="h-4 w-4" />}
              onClick={() => setVariantFilterOpen(true)}
            >
              {variantLabel ? `SKU ${variantLabel}` : filters.variantId ? 'Đang lọc theo biến thể' : 'Biến thể / SKU'}
            </Button>
            <Select
              options={MOVEMENT_TYPE_OPTIONS}
              value={toMovementType(filters.movementType ?? '') ?? ''}
              aria-label="Loại biến động"
              onChange={(event) =>
                onFiltersChange({ movementType: toMovementType(event.target.value) })
              }
              className="h-9 w-36 text-sm"
            />
            {hasFilters && onReset && (
              <Button variant="ghost" size="sm" onClick={onReset}>Đặt lại bộ lọc</Button>
            )}
          </>
        }
      />
      {variantFilterOpen && (
        <MovementVariantFilter
          onClose={() => setVariantFilterOpen(false)}
          onApply={(variantId) => onFiltersChange({ variantId })}
        />
      )}

      <DataTable
        sort={parseSortParam(filters.sort)}
        onSortChange={(sort) => onFiltersChange({ sort: buildSortParam(sort) })}
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        emptyState={
          <EmptyState
            icon={<Activity className="h-10 w-10" />}
            title={hasFilters ? "Không có biến động khớp bộ lọc" : "Chưa có biến động"}
            action={hasFilters && onReset ? { label: "Đặt lại bộ lọc", onClick: onReset } : undefined}
          />
        }
      />

      {data && data.totalItems > 0 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page } as Partial<StockMovementParams>)}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}

function resolveMovementTypeVariant(movementType: string) {
  return movementTypeVariantMap[movementType as keyof typeof movementTypeVariantMap] ?? 'default';
}

function toMovementType(value: string): StockMovementType | undefined {
  return MOVEMENT_TYPES.find((type) => type === (value === 'ADJUSTMENT' ? 'ADJUST' : value));
}
