import { useCatalogWriteAccess } from '@/features/products/hooks/useCatalogWriteAccess';
import { useNavigate } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { queryKeys } from '@/constants/queryKeys';
import { useListWriteFeedback } from '@/shared/hooks/useListWriteFeedback';
import type { QuickEditChange } from '@/shared/components/table/QuickEditPreview';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { SoftDeleteState } from '@/shared/types/api.types';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { useCategories } from '../hooks/useCategories';
import { useUpdateCategory } from '../hooks/useUpdateCategory';
import { CategoryTable } from '../components/CategoryTable';
import type { CategoryListParams } from '../types/category.types';

const DEFAULT_FILTERS: CategoryListParams = {
  page: 0,
  size: 20,
  sort: 'name,asc',
  name: undefined,
  slug: undefined,
  parentId: undefined,
  status: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

export function CategoryListPage() {
  const access = useCatalogWriteAccess('category');
  const navigate = useNavigate();
  const [filters, setFilters] = useTableFilters<CategoryListParams>(DEFAULT_FILTERS);
  const sort = parseSortParam(filters.sort);
  const debouncedName = useDebounce(filters.name ?? '', 300);
  const queryParams: CategoryListParams = { ...filters, name: debouncedName || undefined };
  const { data, isLoading, isError, refetch } = useCategories(queryParams);
  const updateCategory = useUpdateCategory();
  const { listHeading, onSaved, onListRefreshed } = useListWriteFeedback({
    resource: 'Danh mục',
    queryKey: queryKeys.categories.list(queryParams),
    displayedPage: data,
    isError,
    page: filters.page,
    status: filters.status,
    setPage: (page) => setFilters({ page }),
  });

  async function saveQuickEdit(id: string, change: QuickEditChange) {
    const saved = await updateCategory.mutateAsync({ id, body: change });
    onSaved(saved, change.sortOrder !== undefined);
  }

  const handleSortChange = (newSort: SortState) => {
    setFilters({ sort: buildSortParam(newSort), page: 0 });
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <div ref={listHeading} tabIndex={-1} aria-label="Category list">
          <PageHeader
            title="Danh mục"
            description="Group products so customers can browse and filter."
          />
        </div>
        {!access.isLoading && !access.canWrite && (
          <p role="status" className="text-sm text-muted">
            {access.isError ? 'Chưa xác minh được quyền chỉnh sửa.' : 'Bạn chỉ có quyền xem.'}
          </p>
        )}
        <CategoryTable
          canWrite={access.canWrite}
          data={data}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onEdit={(category) => navigate(routes.categories.edit(category.id))}
          onQuickSave={saveQuickEdit}
          onQuickConflictDismiss={(id) => void refetch().then(() => onListRefreshed(id))}
          onQuickRead={updateCategory.readCurrent}
          onCreateNew={() => navigate(routes.categories.create)}
        />
      </div>
    </AdminLayout>
  );
}
