import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, SlidersHorizontal } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { BulkActionBar } from '@/shared/components/table/BulkActionBar';
import { FilterChips, type FilterChip } from '@/shared/components/table/FilterChips';
import { Pagination } from '@/shared/components/table/Pagination';
import { Badge } from '@/shared/components/ui/Badge';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { SafeImage } from '@/shared/components/ui/SafeImage';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDate } from '@/shared/utils/formatDate';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import { routes } from '@/constants/routes';
import type { ColumnDef, SortState, RowSelectionState } from '@/shared/components/table/types';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import type { ProductListItem, ProductListParams } from '../types/product.types';
import type { ProductStatus } from '@/shared/types/enums';
import type { MultiSelectOption } from '@/shared/components/ui/MultiSelectDropdown';
import { ProductRowActions } from './ProductRowActions';

const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Lưu trữ',
};

interface ProductTableProps {
  data: PaginatedResponse<ProductListItem> | undefined;
  isLoading: boolean;
  isSearching: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: ProductListParams;
  onFiltersChange: (updates: Partial<ProductListParams>) => void;
  onReset: () => void;
  onOpenFilters: () => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  categoryOptions: MultiSelectOption[];
  brandOptions: MultiSelectOption[];
  rowSelection: RowSelectionState;
  onRowSelectionChange: (selection: RowSelectionState) => void;
  onBulkPublish?: () => void;
  onBulkArchive?: () => void;
  onBulkDelete?: () => void;
  pendingBulk: 'publish' | 'archive' | 'delete' | null;
  onCreateNew: () => void;
}

export function ProductTable({
  data,
  isLoading,
  isSearching,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  onReset,
  onOpenFilters,
  sort,
  onSortChange,
  categoryOptions,
  brandOptions,
  rowSelection,
  onRowSelectionChange,
  onBulkPublish,
  onBulkArchive,
  onBulkDelete,
  pendingBulk,
  onCreateNew,
}: ProductTableProps) {
  const navigate = useNavigate();
  const isBulkPending = pendingBulk !== null;
  const canSelect = Boolean(onBulkPublish || onBulkArchive || onBulkDelete);

  const columns = useMemo<ColumnDef<ProductListItem>[]>(
    () => [
      ...(canSelect ? [{ id: 'select' }] : []),
      {
        id: 'name',
        className: 'w-[30%] min-w-[13rem] max-w-[19rem]',
        header: 'Sản phẩm',
        headerClassName: 'w-[30%]',
        enableSorting: true,
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-gray-100">
              {row.original.thumbnailUrl ? (
                <SafeImage src={row.original.thumbnailUrl} alt={row.original.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Package className="h-5 w-5 text-gray-300" />
                </div>
              )}
            </div>
            <div className="min-w-0 max-w-full">
              <button
                type="button"
                onClick={() => navigate(routes.products.detail(row.original.id))}
                className="block max-w-full truncate text-left text-sm font-semibold text-primary-700 hover:underline"
                title={row.original.name}
              >
                {row.original.name}
              </button>
              <p className="truncate text-xs text-muted" title={row.original.slug}>{row.original.slug}</p>
              <div className="flex items-center gap-1 text-xs text-muted">
                <span title={row.original.id}>
                  #{row.original.id.length > 16 ? row.original.id.slice(-12) : row.original.id}
                </span>
                <CopyValueButton value={row.original.id} label="Sao chép ID" copiedLabel="Đã sao chép ID" className="px-1 py-0 [&>span]:sr-only" />
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'brand',
        header: 'Thương hiệu',
        className: 'max-w-40',
        headerClassName: 'w-[15%] whitespace-nowrap',
        cell: ({ row }) => (
          <span className="block truncate text-gray-600" title={row.original.brandName ?? undefined}>{row.original.brandName || '-'}</span>
        ),
      },
      {
        id: 'recordStatus',
        header: 'Bản ghi',
        className: 'whitespace-nowrap',
        cell: ({ row }) => {
          const deleted = resolveSoftDeleteState(row.original, filters.deletedState);
          return deleted === undefined
            ? <span title="API chưa cung cấp trạng thái bản ghi">—</span>
            : <Badge variant={deleted ? 'danger' : 'default'} dot>{deleted ? 'Đã xóa' : 'Chưa xóa'}</Badge>;
        },
      },
      {
        id: 'status',
        header: 'Vòng đời',
        className: 'whitespace-nowrap',
        cell: ({ row }) => (
          <StatusBadge type="product" status={row.original.status} label={PRODUCT_STATUS_LABELS[row.original.status]} />
        ),
      },
      {
        id: 'variants',
        header: 'Biến thể',
        headerClassName: 'whitespace-nowrap',
        cell: ({ row }) => (
          <span className="text-gray-600">
            {row.original.hasVariantCounts === false
              ? <span title="API danh sách chưa cung cấp số lượng biến thể">—</span>
              : `${row.original.activeVariantCount}/${row.original.variantCount}`}
          </span>
        ),
      },
      {
        id: 'createdAt',
        header: 'Ngày tạo',
        headerClassName: 'whitespace-nowrap',
        className: 'whitespace-nowrap',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-xs text-gray-500">{formatDate(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        headerClassName: 'w-24 whitespace-nowrap',
        className: 'w-24',
        cell: ({ row }) => <ProductRowActions product={row.original} />,
      },
    ],
    [canSelect, filters.deletedState, navigate],
  );

  const selectedCount = Object.values(rowSelection).filter(Boolean).length;
  const categoryLabelById = useMemo(
    () => new Map(categoryOptions.map((option) => [String(option.value), option.label])),
    [categoryOptions],
  );
  const brandLabelById = useMemo(
    () => new Map(brandOptions.map((option) => [String(option.value), option.label])),
    [brandOptions],
  );

  const filterChips = useMemo<FilterChip[]>(() => {
    const chips: FilterChip[] = [];

    if (filters.categoryId) {
      chips.push({
        key: 'categoryId',
        label: 'Danh mục',
        value: categoryLabelById.get(String(filters.categoryId)) ?? String(filters.categoryId),
      });
    }

    if (filters.status) {
      chips.push({
        key: 'status',
        label: 'Trạng thái',
        value: PRODUCT_STATUS_LABELS[filters.status],
      });
    }

    if (filters.brandId) {
      chips.push({
        key: 'brandId',
        label: 'Thương hiệu',
        value: brandLabelById.get(String(filters.brandId)) ?? String(filters.brandId),
      });
    }

    if (typeof filters.featured === 'boolean') {
      chips.push({
        key: 'featured',
        label: 'Nổi bật',
        value: filters.featured ? 'Có' : 'Không',
      });
    }

    if (typeof filters.minPrice === 'number') {
      chips.push({
        key: 'minPrice',
        label: 'Giá tối thiểu',
        value: formatMoney(filters.minPrice),
      });
    }

    if (typeof filters.maxPrice === 'number') {
      chips.push({
        key: 'maxPrice',
        label: 'Giá tối đa',
        value: formatMoney(filters.maxPrice),
      });
    }

    if (filters.deletedState && filters.deletedState !== SoftDeleteState.ACTIVE) {
      chips.push({
        key: 'deletedState',
        label: 'Bản ghi',
        value: filters.deletedState === SoftDeleteState.DELETED ? 'Đã xóa' : 'Tất cả',
      });
    }

    return chips;
  }, [brandLabelById, categoryLabelById, filters]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <TableToolbar searchPlaceholder="Tìm theo tên hoặc đường dẫn định danh…" />
        <SkeletonTable />
      </div>
    );
  }

  if (isError) {
    return <ErrorCard onRetry={onRetry} />;
  }

  const products = data?.items ?? [];
  const handlePageSelectionChange = (selection: RowSelectionState) => {
    const next = { ...rowSelection };
    for (const { id } of products) {
      if (selection[id]) {
        next[id] = true;
      } else {
        delete next[id];
      }
    }
    onRowSelectionChange(next);
  };

  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface">
      <TableToolbar
        className="p-4 [&>div:first-child]:max-w-none"
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword, page: 0 })}
        searchPlaceholder="Tìm theo tên hoặc đường dẫn định danh…"
        isSearching={isSearching}
        filters={
          <Button variant="secondary" size="sm" onClick={onOpenFilters} leftIcon={<SlidersHorizontal className="size-4" aria-hidden />}>
            Bộ lọc
            {filterChips.length > 0 && (
              <span className="ml-1 rounded-full bg-primary-600 px-1.5 py-0.5 text-xs text-white">
                {filterChips.length}
              </span>
            )}
          </Button>
        }
      />

      {filterChips.length > 0 && (
        <div className="px-4 pb-3">
        <FilterChips
          chips={filterChips}
          onRemove={(key) => onFiltersChange({ [key]: undefined, page: 0 })}
          onReset={onReset}
        />
        </div>
      )}

      {canSelect && selectedCount > 0 && (
        <div className="px-4 pb-3">
        <BulkActionBar
          className="min-w-0 flex-wrap [&>div]:flex-wrap"
          selectedCount={selectedCount}
          actions={
            <>
              {onBulkPublish && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onBulkPublish}
                  isLoading={pendingBulk === 'publish'}
                  disabled={isBulkPending}
                >
                  Xuất bản
                </Button>
              )}
              {onBulkArchive && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onBulkArchive}
                  isLoading={pendingBulk === 'archive'}
                  disabled={isBulkPending}
                >
                  Lưu trữ
                </Button>
              )}
              {onBulkDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={onBulkDelete}
                  isLoading={pendingBulk === 'delete'}
                  disabled={isBulkPending}
                >
                  Xóa
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onRowSelectionChange({})}
                disabled={isBulkPending}
              >
                Bỏ chọn tất cả
              </Button>
            </>
          }
        />
        </div>
      )}

      <DataTable
        className="rounded-none border-0 border-y [&_table]:min-w-[52rem] [&_table]:table-fixed"
        data={products}
        columns={columns}
        getRowId={(row) => row.id}
        sort={sort}
        onSortChange={onSortChange}
        rowSelection={rowSelection}
        onRowSelectionChange={handlePageSelectionChange}
        isSelectionDisabled={isBulkPending}
        emptyState={
          <EmptyState
            icon={<Package className="h-12 w-12" />}
            title={(filterChips.length > 0 || filters.keyword?.trim()) ? 'Không tìm thấy sản phẩm phù hợp' : 'Chưa có sản phẩm'}
            message={
              (filterChips.length > 0 || filters.keyword?.trim())
                ? 'Điều chỉnh hoặc xóa bộ lọc.'
                : filters.deletedState === SoftDeleteState.DELETED
                  ? 'Sản phẩm đã xóa sẽ xuất hiện ở đây.'
                  : 'Tạo sản phẩm đầu tiên để bắt đầu.'
            }
            action={
              (filterChips.length > 0 || filters.keyword?.trim())
                ? { label: 'Xóa bộ lọc', onClick: onReset }
                : { label: 'Tạo sản phẩm', onClick: onCreateNew }
            }
          />
        }
      />

      {data && data.totalItems > 0 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page })}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}
