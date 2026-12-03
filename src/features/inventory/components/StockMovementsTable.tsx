import { useMemo } from 'react';
import { Activity } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Badge } from '@/shared/components/ui/Badge';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { Select } from '@/shared/components/ui/Select';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { ColumnDef } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { StockMovement, StockMovementParams, Warehouse } from '../types/inventory.types';
import { StockMovementType } from '@/shared/types/enums';

const MOVEMENT_TYPES = Object.values(StockMovementType);

const MOVEMENT_TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  ...MOVEMENT_TYPES.map((type) => ({ value: type, label: movementTypeLabel(type) })),
];

const movementTypeVariantMap = {
  IMPORT: 'success',
  EXPORT: 'danger',
  ADJUST: 'warning',
  RETURN: 'info',
  RESERVE: 'warning',
  RELEASE: 'info',
} as const;

function movementTypeLabel(type: string) {
  return type === 'ADJUST' ? 'Adjustment' : formatEnumLabel(type);
}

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
}

export function StockMovementsTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  warehouses,
}: StockMovementsTableProps) {
  const warehouseOptions = [
    { value: '', label: 'All warehouses' },
    ...warehouses.map((warehouse) => ({ value: String(warehouse.id), label: warehouse.name })),
  ];

  const columns = useMemo<ColumnDef<StockMovement>[]>(
    () => [
      {
        id: 'date',
        header: 'Date',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-gray-500">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'variant',
        header: 'Variant',
        cell: ({ row }) => {
          const primaryLabel = row.original.variantName || row.original.sku || 'Unknown variant';
          const secondaryLabel =
            row.original.variantName && row.original.sku ? row.original.sku : null;

          return (
            <div>
              <p className="text-sm font-medium text-gray-900">{primaryLabel}</p>
              <div className="mt-0.5 flex items-center gap-2">
                {secondaryLabel && (
                  <p className="font-mono text-xs text-gray-400">{secondaryLabel}</p>
                )}
                {!row.original.variantName && row.original.variantId && (
                  <CopyValueButton
                    value={row.original.variantId}
                    label="Copy ID"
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
        header: 'Warehouse',
        cell: ({ row }) => {
          const hasWarehouseName = Boolean(row.original.warehouseName);
          return (
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">
                {row.original.warehouseName || 'Unknown warehouse'}
              </span>
              {!hasWarehouseName && row.original.warehouseId && (
                <CopyValueButton
                  value={row.original.warehouseId}
                  label="Copy ID"
                  className="px-0 py-0 text-[11px] text-gray-400 hover:bg-transparent hover:text-gray-600"
                />
              )}
            </div>
          );
        },
      },
      {
        id: 'type',
        header: 'Type',
        cell: ({ row }) => (
          <Badge variant={resolveMovementTypeVariant(row.original.movementType)}>
            {movementTypeLabel(row.original.movementType)}
          </Badge>
        ),
      },
      {
        id: 'quantity',
        header: 'Recorded on-hand change',
        headerClassName: 'text-right',
        className: 'text-right tabular-nums',
        cell: ({ row }) => {
          const change = onHandDelta(row.original);
          return (
            <span className="font-semibold">
              {change === null ? '—' : change > 0 ? `+${change}` : change}
            </span>
          );
        },
      },
      {
        id: 'onHand',
        header: 'On hand (before → after)',
        className: 'tabular-nums',
        cell: ({ row }) => {
          const movement = row.original;
          return (
            <>
              <BalanceChange before={movement.beforeOnHand} after={movement.afterOnHand} />
              {hasInconsistentOnHandBalance(movement, onHandDelta(movement)) && (
                <p className="text-xs text-warning-700">Balance conflicts with recorded change</p>
              )}
            </>
          );
        },
      },
      {
        id: 'reserved',
        header: 'Reserved (before → after)',
        className: 'tabular-nums',
        cell: ({ row }) => (
          <BalanceChange before={row.original.beforeReserved} after={row.original.afterReserved} />
        ),
      },
      {
        id: 'available',
        header: 'Available (before → after)',
        className: 'tabular-nums',
        cell: ({ row }) => (
          <BalanceChange
            before={row.original.beforeAvailable}
            after={row.original.afterAvailable}
          />
        ),
      },
      {
        id: 'note',
        header: 'Note',
        cell: ({ row }) => (
          <span className="block max-w-[200px] truncate text-xs text-gray-400">
            {row.original.note ?? 'No note'}
          </span>
        ),
      },
      {
        id: 'by',
        header: 'By',
        cell: ({ row }) => <span className="text-xs text-gray-500">{row.original.createdBy}</span>,
      },
    ],
    [],
  );

  if (isLoading) return <SkeletonTable rows={8} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        filters={
          <>
            <Select
              options={warehouseOptions}
              value={String(filters.warehouseId ?? '')}
              onChange={(event) =>
                onFiltersChange({
                  warehouseId: event.target.value || undefined,
                })
              }
              className="h-9 w-44 text-sm"
            />
            <Select
              options={MOVEMENT_TYPE_OPTIONS}
              value={toMovementType(filters.movementType ?? '') ?? ''}
              aria-label="Movement type"
              onChange={(event) =>
                onFiltersChange({ movementType: toMovementType(event.target.value) })
              }
              className="h-9 w-36 text-sm"
            />
          </>
        }
      />

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        emptyState={
          <EmptyState
            icon={<Activity className="h-10 w-10" />}
            title="No movements yet"
            message="Stock movements will appear here after imports or adjustments."
          />
        }
      />

      {data && data.totalPages > 1 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page } as Partial<StockMovementParams>)}
          onPageSizeChange={(size) => onFiltersChange({ size } as Partial<StockMovementParams>)}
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
