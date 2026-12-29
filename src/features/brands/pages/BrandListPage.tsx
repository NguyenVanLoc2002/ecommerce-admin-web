import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useCatalogWriteAccess } from '@/features/products/hooks/useCatalogWriteAccess';
import { useState } from 'react';
import { queryKeys } from '@/constants/queryKeys';
import { useListWriteFeedback } from '@/shared/hooks/useListWriteFeedback';
import type { QuickEditChange } from '@/shared/components/table/QuickEditPreview';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { toast } from '@/shared/stores/uiStore';
import { AppError, SoftDeleteState } from '@/shared/types/api.types';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { useBrands } from '../hooks/useBrands';
import { useCreateBrand } from '../hooks/useCreateBrand';
import { useUpdateBrand } from '../hooks/useUpdateBrand';
import { BrandTable } from '../components/BrandTable';
import { BrandForm } from '../components/BrandForm';
import type { Brand, BrandListParams } from '../types/brand.types';
import type { BrandFormValues } from '../schemas/brandSchema';

const DEFAULT_FILTERS: BrandListParams = {
  page: 0,
  size: 20,
  sort: 'name,asc',
  name: undefined,
  status: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

export function BrandListPage() {
  const access = useCatalogWriteAccess('brand');
  const [filters, setFilters] = useTableFilters<BrandListParams>(DEFAULT_FILTERS);
  const sort = parseSortParam(filters.sort);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | undefined>();

  const debouncedName = useDebounce(filters.name ?? '', 300);
  const queryParams: BrandListParams = { ...filters, name: debouncedName || undefined };

  const { data, isLoading, isError, refetch } = useBrands(queryParams);
  const createBrand = useCreateBrand();
  const updateBrand = useUpdateBrand();
  const { listHeading, onSaved, onListRefreshed } = useListWriteFeedback({
    resource: 'Thương hiệu',
    queryKey: queryKeys.brands.list(queryParams),
    displayedPage: data,
    isError,
    page: filters.page,
    status: filters.status,
    setPage: (page) => setFilters({ page }),
  });

  async function saveQuickEdit(id: string, change: QuickEditChange) {
    const saved = await updateBrand.mutateAsync({ id, body: change });
    onSaved(saved, change.sortOrder !== undefined);
  }

  const isSubmitting = createBrand.isPending || updateBrand.isPending;

  const openForm = (brand?: Brand) => {
    setEditingBrand(brand);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingBrand(undefined);
  };

  const handleSortChange = (newSort: SortState) => {
    setFilters({ sort: buildSortParam(newSort), page: 0 });
  };

  const handleSubmit = async (values: BrandFormValues) => {
    const payload = {
      name: values.name,
      slug: values.slug,
      description: values.description,
      logoUrl: values.logoStorageKey ? undefined : (values.logoUrl ?? ''),
      logoStorageKey: values.logoStorageKey || undefined,
    };

    try {
      if (editingBrand) {
        await updateBrand.mutateAsync({
          id: editingBrand.id,
          body: {
            ...payload,
            ...(values.status ? { status: values.status } : {}),
          },
        });
        toast.success('Đã lưu thương hiệu.');
      } else {
        await createBrand.mutateAsync(payload);
        toast.success('Đã tạo thương hiệu.');
      }
      closeForm();
    } catch (err) {
      if (err instanceof AppError) {
        if (err.code === 'CONFLICT') {
          toast.error('Tên hoặc đường dẫn định danh đã được sử dụng.');
        } else if (err.fieldErrors?.length) {
          throw err;
        } else {
          toast.error(getAdminErrorMessage(err, 'Không lưu được thương hiệu. Vui lòng thử lại.'));
        }
      } else {
        toast.error('Không lưu được thương hiệu. Vui lòng thử lại.');
      }
    }
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <div ref={listHeading} tabIndex={-1} aria-label="Danh sách thương hiệu">
          <PageHeader title="Thương hiệu" description="Quản lý thương hiệu của sản phẩm." />
        </div>

        {!access.isLoading && !access.canWrite && (
          <p role="status" className="text-sm text-muted">
            {access.isError ? 'Chưa xác minh được quyền chỉnh sửa.' : 'Bạn chỉ có quyền xem.'}
          </p>
        )}
        <BrandTable
          canWrite={access.canWrite}
          data={data}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onEdit={openForm}
          onQuickSave={saveQuickEdit}
          onQuickConflictDismiss={(id) => void refetch().then(() => onListRefreshed(id))}
          onQuickRead={updateBrand.readCurrent}
          onCreateNew={() => openForm()}
        />
      </div>

      <BrandForm
        open={formOpen && access.canWrite}
        onClose={closeForm}
        brand={editingBrand}
        isSubmitting={isSubmitting}
        onSubmit={(values) => void handleSubmit(values)}
      />
    </AdminLayout>
  );
}
