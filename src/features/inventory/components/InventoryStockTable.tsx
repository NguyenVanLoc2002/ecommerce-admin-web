import { useMemo } from 'react';
import { Download, SlidersHorizontal, PackageSearch, Filter } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { cn } from '@/shared/utils/cn';
import type { ColumnDef } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { InventoryStock, InventoryStockParams } from '../types/inventory.types';

interface InventoryStockTableProps {
  data: PaginatedResponse<InventoryStock> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: InventoryStockParams;
  onFiltersChange: (updates: Partial<InventoryStockParams>) => void;
  onReset: () => void;
  onOpenFilters: () => void;
  activeFilterCount: number;
  canWrite: boolean;
  onImport: (stock: InventoryStock) => void;
  onAdjust: (stock: InventoryStock) => void;
  onImportNew: () => void;
  exportSelection?: {
    ids: ReadonlySet<string>;
    setSelected: (ids: string[], selected: boolean) => void;
  };
}

function AvailabilityCell({ value }: { value: number }) {
  return (
    <span
      className={cn(
        'font-semibold tabular-nums',
        value === 0 ? 'text-danger-600' : value <= 5 ? 'text-warning-600' : 'text-success-700',
      )}
    >
      {value}
    </span>
  );
}

export function InventoryStockTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  onReset,
  onOpenFilters,
  activeFilterCount,
  canWrite,
  onImport,
  onAdjust,
  onImportNew,
  exportSelection,
}: InventoryStockTableProps) {
  const hasActiveFilters = activeFilterCount > 0;
  const pageIds = useMemo(() => data?.items.map(({ id }) => id) ?? [], [data]);
  const selectedOnPage = pageIds.filter((id) => exportSelection?.ids.has(id)).length;
  const pageChecked = pageIds.length > 0 && selectedOnPage === pageIds.length;

  const columns = useMemo<ColumnDef<InventoryStock>[]>(
    () => [
      ...(exportSelection && pageIds.length
        ? [
            {
              id: 'exportSelection',
              header: () => (
                <input
                  type="checkbox"
                  aria-label="Select all stock rows on this page"
                  checked={pageChecked}
                  ref={(input) => {
                    if (input) input.indeterminate = !pageChecked && selectedOnPage > 0;
                  }}
                  onChange={(event) => exportSelection.setSelected(pageIds, event.target.checked)}
                />
              ),
              cell: ({ row: { original } }) => (
                <input
                  type="checkbox"
                  aria-label={`Select ${original.sku} at ${original.warehouseName}`}
                  checked={exportSelection.ids.has(original.id)}
                  onChange={(event) =>
                    exportSelection.setSelected([original.id], event.target.checked)
                  }
                />
              ),
            } satisfies ColumnDef<InventoryStock>,
          ]
        : []),
      {
        id: 'product',
        header: 'Product / Variant',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium text-gray-900">{row.original.productName}</p>
            <p className="text-xs text-gray-500">
              <span className="font-mono">{row.original.sku}</span>
              {' - '}
              {row.original.variantName}
            </p>
          </div>
        ),
      },
      {
        id: 'warehouse',
        header: 'Warehouse',
        cell: ({ row }) => (
          <span className="text-sm text-gray-700">{row.original.warehouseName}</span>
        ),
      },
      {
        id: 'onHand',
        header: 'On Hand',
        headerClassName: 'text-right',
        className: 'text-right tabular-nums',
        cell: ({ row }) => <span className="font-medium text-gray-800">{row.original.onHand}</span>,
      },
      {
        id: 'reserved',
        header: 'Reserved',
        headerClassName: 'text-right',
        className: 'text-right tabular-nums',
        cell: ({ row }) => <span className="text-gray-500">{row.original.reserved}</span>,
      },
      {
        id: 'available',
        header: 'Available',
        headerClassName: 'text-right',
        className: 'text-right',
        cell: ({ row }) => <AvailabilityCell value={row.original.available} />,
      },
      {
        id: 'updatedAt',
        header: 'Updated',
        cell: ({ row }) => (
          <span className="text-xs text-gray-400">{formatDateTime(row.original.updatedAt)}</span>
        ),
      },
      ...(canWrite
        ? [
            {
              id: 'actions',
              header: '',
              className: 'w-40',
              cell: ({ row }) => (
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onImport(row.original)}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    Record import
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onAdjust(row.original)}
                    leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                  >
                    Adjust
                  </Button>
                </div>
              ),
            } satisfies ColumnDef<InventoryStock>,
          ]
        : []),
    ],
    [canWrite, onImport, onAdjust, exportSelection, pageIds, pageChecked, selectedOnPage],
  );

  if (isLoading) return <SkeletonTable rows={8} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined })}
        searchPlaceholder="Search by SKU or product name..."
        filters={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenFilters}
              leftIcon={<Filter className="h-4 w-4" />}
            >
              Filters
              {hasActiveFilters && (
                <span className="ml-1 rounded-full bg-primary-600 px-1.5 py-0.5 text-xs text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={onReset}>
                Clear Filters
              </Button>
            )}
          </div>
        }
        actions={
          canWrite && (
            <Button size="sm" onClick={onImportNew} leftIcon={<Download className="h-4 w-4" />}>
              Record Stock Import
            </Button>
          )
        }
      />

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        emptyState={
          <EmptyState
            icon={<PackageSearch className="h-10 w-10" />}
            title={
              hasActiveFilters ? 'No stock records match your filters' : 'No stock records found'
            }
            message={
              hasActiveFilters
                ? 'Try adjusting or clearing your inventory filters.'
                : 'Stock receipts require an existing stock record.'
            }
            action={hasActiveFilters ? { label: 'Clear Filters', onClick: onReset } : undefined}
          />
        }
      />

      {data && data.totalPages > 1 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page } as Partial<InventoryStockParams>)}
          onPageSizeChange={(size) => onFiltersChange({ size } as Partial<InventoryStockParams>)}
        />
      )}
    </div>
  );
}
