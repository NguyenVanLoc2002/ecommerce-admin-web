import { ForbiddenState } from '@/shared/components/feedback/ForbiddenState';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { Tooltip } from '@/shared/components/ui/Tooltip';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { toast } from '@/shared/stores/uiStore';
import { hasPermission, usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { AppError, SoftDeleteState } from '@/shared/types/api.types';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState, RowSelectionState } from '@/shared/components/table/types';
import type { MultiSelectOption } from '@/shared/components/ui/MultiSelectDropdown';
import { useProducts } from '../hooks/useProducts';
import { useBulkUpdateProductStatus, useBulkDeleteProducts } from '../hooks/useBulkProducts';
import { useBrandOptions, useCategoryOptions } from '../hooks/useCatalogOptions';
import { useReindexProductSearch } from '../hooks/useReindexProductSearch';
import { ProductTable } from '../components/ProductTable';
import { ProductFiltersDrawer } from '../components/ProductFiltersDrawer';
import { ProductBulkStatusResults } from '../components/ProductBulkStatusResults';
import type {
  ProductBulkStatus,
  ProductBulkStatusResult,
  ProductListParams,
} from '../types/product.types';
import { resolveProductListQuery } from '../utils/productListQuery';

const DEFAULT_FILTERS: ProductListParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  keyword: undefined,
  status: undefined,
  categoryId: undefined,
  brandId: undefined,
  minPrice: undefined,
  maxPrice: undefined,
  featured: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

type BulkAction = 'publish' | 'archive' | 'delete';

const STATUS_ACTIONS = {
  PUBLISHED: {
    action: 'publish',
    label: 'Xuất bản',
    description: 'Selected products will be visible to customers.',
  },
  ARCHIVED: {
    action: 'archive',
    label: 'Lưu trữ',
    description: 'Sản phẩm đã lưu trữ sẽ được ẩn khỏi cửa hàng.',
  },
} as const;

export function ProductListPage() {
  const navigate = useNavigate();
  const { confirm } = useConfirmDialog();
  const canReindex = usePermission('products', 'maintenance');
  const canWriteProducts = usePermission('products', 'write');
  const canDeleteProducts = usePermission('products', 'delete');
  const [urlFilters, setFilters, resetFilters] = useTableFilters<ProductListParams>(
    DEFAULT_FILTERS,
    {
      booleanKeys: ['featured'],
      numberKeys: ['minPrice', 'maxPrice'],
    },
  );
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingBulk, setPendingBulk] = useState<{
    action: BulkAction;
    retryingId?: string;
  } | null>(null);
  const [statusResult, setStatusResult] = useState<ProductBulkStatusResult | null>(null);
  const bulkLocked = useRef(false);

  const rawKeyword = urlFilters.keyword ?? '';
  const debouncedKeyword = useDebounce(rawKeyword, 300);
  const resolvedQuery = resolveProductListQuery(urlFilters, debouncedKeyword);
  const filters = { ...urlFilters, status: resolvedQuery.request.status };
  const sort = parseSortParam(resolvedQuery.sort);
  const trimmedKeyword = rawKeyword.trim();
  const isKeywordDebouncing = trimmedKeyword !== (resolvedQuery.keyword ?? '');

  const { data, isLoading, isFetching, isError, error, refetch } = useProducts(resolvedQuery.request);
  const bulkUpdateStatus = useBulkUpdateProductStatus();
  const bulkDelete = useBulkDeleteProducts();
  const reindexProductSearch = useReindexProductSearch();
  const { data: categoriesData } = useCategoryOptions();
  const { data: brandsData } = useBrandOptions();

  useEffect(() => {
    if (data && !isFetching && !isError && !isKeywordDebouncing) {
      const lastPage = Math.max(data.totalPages - 1, 0);
      if (filters.page > lastPage) setFilters({ page: lastPage });
    }
  }, [data, filters.page, isError, isFetching, isKeywordDebouncing, setFilters]);

  const selectedIds = Object.entries(rowSelection)
    .filter(([, value]) => value)
    .map(([id]) => id);

  const categoryOptions: MultiSelectOption[] = (categoriesData ?? []).map((category) => ({
    value: category.id,
    label: category.name,
  }));
  const brandOptions: MultiSelectOption[] = (brandsData ?? []).map((brand) => ({
    value: brand.id,
    label: brand.name,
  }));

  const handleSortChange = (newSort: SortState) => {
    setFilters({ sort: buildSortParam(newSort), page: 0 });
  };

  const handleBulkStatus = async (status: ProductBulkStatus, retryingId?: string) => {
    if (!canWriteProducts || bulkLocked.current) return;
    const ids = retryingId ? [retryingId] : selectedIds;
    if (ids.length === 0) return;

    const { action, label, description } = STATUS_ACTIONS[status];
    bulkLocked.current = true;
    try {
      if (!retryingId) {
        const ok = await confirm({
          title:
            status === 'ARCHIVED'
              ? 'Lưu trữ ' + ids.length + ' sản phẩm?'
              : `Publish ${ids.length} product${ids.length > 1 ? 's' : ''}?`,
          description,
          confirmLabel: label,
        });
        if (!ok) return;
      }
      if (!hasPermission('products', 'write')) return;

      setPendingBulk({ action, retryingId });
      const result = await bulkUpdateStatus.mutateAsync({ ids, status });
      const succeeded = new Set(
        result.outcomes.filter((outcome) => outcome.succeeded).map((outcome) => outcome.id),
      );
      setRowSelection((selection) =>
        Object.fromEntries(
          Object.entries(selection).filter(([id, checked]) => checked && !succeeded.has(id)),
        ),
      );
      const [retriedOutcome] = result.outcomes;
      setStatusResult((previous) =>
        retryingId && previous
          ? {
              ...previous,
              outcomes: previous.outcomes.map((outcome) =>
                outcome.id === retryingId ? retriedOutcome : outcome,
              ),
            }
          : result,
      );
    } catch {
      toast.error('Không thể cập nhật trạng thái sản phẩm. Vui lòng thử lại.');
    } finally {
      setPendingBulk(null);
      bulkLocked.current = false;
    }
  };

  const handleBulkDelete = async () => {
    if (!canDeleteProducts || bulkLocked.current || selectedIds.length === 0) return;
    bulkLocked.current = true;
    try {
      const ok = await confirm({
        title:
          `Delete ${selectedIds.length} product${selectedIds.length > 1 ? 's' : ''}?`,
        description: 'This action cannot be undone.',
        confirmLabel: 'Xóa',
        variant: 'destructive',
      });
      if (!ok || !hasPermission('products', 'delete')) return;

      setPendingBulk({ action: 'delete' });
      const result = await bulkDelete.mutateAsync(selectedIds);
      setRowSelection({});
      if (result.failed > 0) {
        toast.warning(`${result.succeeded} deleted successfully, ${result.failed} failed.`);
      } else {
        toast.success(
          result.succeeded === 1
            ? 'Đã xóa sản phẩm.'
            : 'Products deleted successfully.',
        );
      }
    } finally {
      setPendingBulk(null);
      bulkLocked.current = false;
    }
  };

  const handleReindexSearch = async () => {
    if (!canReindex) {
      return;
    }

    const ok = await confirm({
      title: 'Rebuild product search index?',
      description:
        'This refreshes the internal FULLTEXT search field for active products.',
      confirmLabel: 'Reindex',
    });
    if (!ok) return;

    try {
      const result = await reindexProductSearch.mutateAsync();
      toast.success(`Search index rebuilt for ${result.totalProcessed} products.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to rebuild search index.');
    }
  };

  if (error instanceof AppError && error.code === 'FORBIDDEN') {
    return <AdminLayout><ForbiddenState /></AdminLayout>;
  }

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title="Sản phẩm"
          actions={
            <>
              {canReindex ? (
                <Button
                  variant="secondary"
                  onClick={() => void handleReindexSearch()}
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                  isLoading={reindexProductSearch.isPending}
                >
                  Lập lại chỉ mục
                </Button>
              ) : (
                <Tooltip content="Cần quyền quản trị">
                  <span>
                    <Button
                      variant="secondary"
                      disabled
                      leftIcon={<RefreshCw className="h-4 w-4" />}
                    >
                      Lập lại chỉ mục
                    </Button>
                  </span>
                </Tooltip>
              )}
              <Button onClick={() => navigate(routes.products.create)} leftIcon={<Plus className="size-4" aria-hidden />}>
                Tạo sản phẩm
              </Button>
            </>
          }
        />

        {statusResult && (
          <ProductBulkStatusResults
            result={statusResult}
            onRetry={
              canWriteProducts ? (id) => void handleBulkStatus(statusResult.status, id) : undefined
            }
            pending={pendingBulk !== null}
            retryingId={pendingBulk?.retryingId}
          />
        )}
        <ProductTable
          data={data}
          isLoading={isLoading}
          isSearching={isKeywordDebouncing || (isFetching && trimmedKeyword.length > 0)}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          onOpenFilters={() => setFiltersOpen(true)}
          sort={sort}
          onSortChange={handleSortChange}
          categoryOptions={categoryOptions}
          brandOptions={brandOptions}
          rowSelection={rowSelection}
          onRowSelectionChange={setRowSelection}
          onBulkPublish={canWriteProducts ? () => void handleBulkStatus('PUBLISHED') : undefined}
          onBulkArchive={canWriteProducts ? () => void handleBulkStatus('ARCHIVED') : undefined}
          onBulkDelete={canDeleteProducts ? () => void handleBulkDelete() : undefined}
          pendingBulk={pendingBulk?.action ?? null}
          onCreateNew={() => navigate(routes.products.create)}
        />
      </div>

      <ProductFiltersDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        categoryOptions={categoryOptions}
        brandOptions={brandOptions}
        onApply={setFilters}
        onReset={resetFilters}
      />
    </AdminLayout>
  );
}
