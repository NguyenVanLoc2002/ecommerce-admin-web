import { useMemo } from 'react';
import { Download, PackageSearch, Filter, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { FilterChips, type FilterChip } from '@/shared/components/table/FilterChips';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import { StockRowActions } from './StockRowActions';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { cn } from '@/shared/utils/cn';
import type { ColumnDef } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { InventoryStock, InventoryStockParams, Warehouse } from '../types/inventory.types';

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
  onAdjustNew: () => void;
  checkingAccess: boolean;
  accessError: boolean;
  onHistory: (stock: InventoryStock) => void;
  warehouses: Warehouse[];
  exportSelection?: {
    ids: ReadonlySet<string>;
    setSelected: (ids: string[], selected: boolean) => void;
  };
}

function matchedWarehouseName(data: PaginatedResponse<InventoryStock> | undefined, id: string) {
  return data?.items.find((row) => row.warehouseId === id)?.warehouseName ?? 'Kho đã chọn';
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

export function StockAvailabilityBadge({ stock }: { stock: Pick<InventoryStock, 'onHand' | 'reserved' | 'available'> }) {
  const available = stock.available > 0;
  const held = stock.available === 0 && stock.onHand > 0 && stock.reserved === stock.onHand;
  return (
    <span className={cn(
      'inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium',
      available ? 'bg-success-50 text-success-700' : held ? 'bg-warning-50 text-gray-700' : 'bg-danger-50 text-danger-700',
    )}>
      {available ? 'Còn khả dụng' : held ? 'Đang giữ toàn bộ' : 'Hết tồn'}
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
  onAdjustNew,
  checkingAccess,
  accessError,
  onHistory,
  warehouses,
  exportSelection,
}: InventoryStockTableProps) {
  const canReadProduct = usePermission('products', 'read');
  const hasActiveFilters = activeFilterCount > 0;
  const viewedWarehouse = filters.warehouseId
    ? warehouses.find(({ id }) => id === filters.warehouseId)?.name ?? matchedWarehouseName(data, filters.warehouseId)
    : null;
  const matchedProduct = data?.items.find(({ productId }) => productId === filters.productId);
  const matchedVariant = data?.items.find(({ variantId }) => variantId === filters.variantId);
  const chips: FilterChip[] = [];
  if (filters.warehouseId) chips.push({ key: 'warehouseId', label: 'Kho', value: warehouses.find(({ id }) => id === filters.warehouseId)?.name ?? filters.warehouseId });
  if (filters.productId) chips.push({ key: 'productId', label: 'Sản phẩm', value: matchedProduct?.productName ?? filters.productId });
  if (filters.variantId) chips.push({ key: 'variantId', label: 'Biến thể', value: matchedVariant?.sku ?? filters.variantId });
  if (filters.variantStatus) chips.push({ key: 'variantStatus', label: 'Trạng thái biến thể', value: filters.variantStatus === 'ACTIVE' ? 'Đang hoạt động' : filters.variantStatus === 'INACTIVE' ? 'Ngừng hoạt động' : filters.variantStatus });
  if (filters.lowStockThreshold !== undefined) chips.push({ key: 'lowStockThreshold', label: 'Ngưỡng tồn thấp', value: String(filters.lowStockThreshold) });
  if (filters.sku) chips.push({ key: 'sku', label: 'SKU', value: filters.sku });
  if (filters.outOfStock) chips.push({ key: 'outOfStock', label: 'Khả dụng', value: 'Hết hàng' });
  if (filters.lowStock) chips.push({ key: 'lowStock', label: 'Khả dụng', value: 'Tồn thấp' });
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
                  aria-label="Chọn mọi dòng tồn trên trang"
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
                  aria-label={`Chọn ${original.sku} tại ${original.warehouseName}`}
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
        id: 'warehouse',
        header: 'Kho',
        enableSorting: true,
        sortField: 'warehouse.name',
        cell: ({ row }) => (
          <span className="text-sm text-gray-700">{row.original.warehouseName}</span>
        ),
      },
      {
        id: 'product',
        header: 'Sản phẩm / Biến thể',
        cell: ({ row }) => (
          <div>
            {canReadProduct ? (
              <Link className="font-medium text-primary-700 hover:underline" to={routes.products.detail(row.original.productId)}>{row.original.productName}</Link>
            ) : <span className="font-medium">{row.original.productName}</span>}
            <div className="flex flex-wrap items-center gap-1 text-xs text-gray-500">
              {canReadProduct ? (
                <Link className="font-mono text-primary-700 hover:underline" to={routes.products.variants(row.original.productId)}>{row.original.sku}</Link>
              ) : <span className="font-mono">{row.original.sku}</span>}
              <span>· {row.original.variantName}</span>
              {row.original.sku && (
                <CopyValueButton value={row.original.sku} label="Sao chép SKU" copiedLabel="Đã sao chép SKU" className="p-1 [&>span]:sr-only" />
              )}
            </div>
          </div>
        ),
      },
      {
        id: 'onHand',
        enableSorting: true,
        header: 'Tồn thực tế',
        headerClassName: 'text-right',
        className: 'text-right tabular-nums',
        cell: ({ row }) => <span className="font-medium text-gray-800">{row.original.onHand}</span>,
      },
      {
        id: 'reserved',
        enableSorting: true,
        header: 'Đang giữ',
        headerClassName: 'text-right',
        className: 'text-right tabular-nums',
        cell: ({ row }) => <span className="text-gray-500">{row.original.reserved}</span>,
      },
      {
        id: 'available',
        enableSorting: true,
        header: 'Khả dụng',
        headerClassName: 'text-right',
        className: 'text-right',
        cell: ({ row }) => <AvailabilityCell value={row.original.available} />,
      },
      {
        id: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <StockAvailabilityBadge stock={row.original} />,
      },
      {
        id: 'updatedAt',
        enableSorting: true,
        header: 'Cập nhật lúc',
        cell: ({ row }) => (
          <span className="text-xs text-gray-400">{formatDateTime(row.original.updatedAt)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        className: 'w-14 text-right',
        headerClassName: 'whitespace-nowrap',
        cell: ({ row: { original } }) => (
          <StockRowActions
            sku={original.sku}
            onImport={canWrite ? () => onImport(original) : undefined}
            onAdjust={canWrite ? () => onAdjust(original) : undefined}
            onHistory={() => onHistory(original)}
          />
        ),
      },
    ],
    [canReadProduct, canWrite, onImport, onAdjust, onHistory, exportSelection, pageIds, pageChecked, selectedOnPage],
  );

  if (isLoading) return <SkeletonTable rows={8} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined })}
        searchPlaceholder="Tìm SKU hoặc tên sản phẩm…"
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Kho"
              value={filters.warehouseId ?? ''}
              onChange={(event) => onFiltersChange({ warehouseId: event.target.value || undefined })}
              options={[{ value: '', label: 'Tất cả kho' }, ...warehouses.map(({ id, name }) => ({ value: id, label: name }))]}
              className="h-9 w-40"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenFilters}
              leftIcon={<Filter className="h-4 w-4" />}
            >
              Bộ lọc
              {hasActiveFilters && (
                <span className="ml-1 rounded-full bg-primary-600 px-1.5 py-0.5 text-xs text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            {hasActiveFilters && chips.length === 0 && (
              <Button variant="ghost" size="sm" onClick={onReset}>
                Đặt lại bộ lọc
              </Button>
            )}
          </div>
        }
        actions={
          canWrite && (
            <>
              <Button variant="secondary" size="sm" onClick={onAdjustNew} leftIcon={<SlidersHorizontal className="h-4 w-4" />}>
                Điều chỉnh tồn
              </Button>
              <Button size="sm" onClick={onImportNew} leftIcon={<Download className="h-4 w-4" />}>
                Nhập kho
              </Button>
            </>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700" aria-label="Phạm vi và quyền tồn kho">
        <p><strong>Kho đang xem:</strong> {viewedWarehouse ?? 'Tất cả kho trong kết quả'}</p>
        <p><strong>Quyền:</strong> {accessError ? 'Chưa xác minh quyền ghi' : checkingAccess ? 'Đang kiểm tra quyền' : canWrite ? 'Đọc và ghi tồn kho' : 'Chỉ đọc tồn kho'}</p>
      </div>
      <FilterChips resetLabel="Đặt lại bộ lọc" removeLabel={(label) => `Bỏ bộ lọc ${label}`} chips={chips} onRemove={(key) => onFiltersChange(key === 'productId' ? { productId: undefined, variantId: undefined } : { [key]: undefined })} onReset={onReset} />
      <DataTable
        sort={parseSortParam(filters.sort)}
        onSortChange={(sort) => onFiltersChange({ sort: buildSortParam(sort), page: 0 })}
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        emptyState={
          <EmptyState
            icon={<PackageSearch className="h-10 w-10" />}
            title={
              hasActiveFilters ? 'Không có tồn kho khớp bộ lọc' : 'Chưa có tồn kho'
            }
            message={
              hasActiveFilters
                ? 'Thay đổi hoặc đặt lại bộ lọc.'
                : 'Nhập kho cần bản ghi tồn đã có.'
            }
            action={hasActiveFilters ? { label: 'Đặt lại bộ lọc', onClick: onReset } : undefined}
          />
        }
      />

      {data && data.totalItems > 0 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page } as Partial<InventoryStockParams>)}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}
