import { useCatalogWriteAccess } from '@/features/products/hooks/useCatalogWriteAccess';
import { ForbiddenState } from '@/shared/components/feedback/ForbiddenState';
import { FormFooter } from '@/shared/components/form/FormFooter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { SkeletonForm } from '@/shared/components/feedback/Skeleton';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError, SoftDeleteState } from '@/shared/types/api.types';
import { CategoryForm } from '../components/CategoryForm';
import { useCategories } from '../hooks/useCategories';
import { useCategory } from '../hooks/useCategory';
import { useCreateCategory } from '../hooks/useCreateCategory';
import { useUpdateCategory } from '../hooks/useUpdateCategory';
import type { CategoryListParams } from '../types/category.types';
import type { CategoryFormValues } from '../schemas/categorySchema';

const PARENT_CATEGORY_PARAMS: CategoryListParams = {
  page: 0,
  size: 200,
  sort: 'name,asc',
  deletedState: SoftDeleteState.ACTIVE,
};

export function CategoryEditPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const access = useCatalogWriteAccess('category');
  const { confirm } = useConfirmDialog();
  const [isDirty, setIsDirty] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const isEditMode = id !== undefined;
  const { data: category, isLoading, isError, error, refetch } = useCategory(id);
  const { data: parentCategoryData } = useCategories(PARENT_CATEGORY_PARAMS);
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const isSubmitting = createCategory.isPending || updateCategory.isPending;
  const isNotFound = isEditMode && isError && error instanceof AppError && error.code === 'CATEGORY_NOT_FOUND';

  useBreadcrumbLabel(
    id ? routes.categories.edit(id) : undefined,
    isEditMode ? (isNotFound ? 'Không tìm thấy' : (category?.name ?? 'Đang tải…')) : undefined,
  );

  const requestNavigation = async (target: string) => {
    if (isDirty) {
      const confirmed = await confirm({
        title: 'Hủy thay đổi chưa lưu?',
        description: 'Your category changes have not been saved.',
        confirmLabel: 'Hủy thay đổi',
        variant: 'destructive',
      });
      if (!confirmed) return;
    }
    navigate(target);
  };

  const handleSubmit = async (values: CategoryFormValues) => {
    if (!access.canWrite) return;
    const payload = {
      ...(values.returnPolicy ? { returnPolicy: values.returnPolicy } : {}),
      parentId: values.parentId,
      name: values.name,
      slug: values.slug,
      description: values.description,
      imageUrl: values.imageStorageKey ? undefined : (values.imageUrl ?? ''),
      imageStorageKey: values.imageStorageKey || undefined,
      sortOrder: values.sortOrder,
    };

    if (category) {
      await updateCategory.mutateAsync({
        id: category.id,
        body: { ...payload, ...(values.status ? { status: values.status } : {}) },
      });
      toast.success('Đã lưu danh mục.');
      return;
    }

    const created = await createCategory.mutateAsync(payload);
    toast.success('Đã tạo danh mục.');
    navigate(routes.categories.edit(created.id), { replace: true });
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title={isEditMode ? (access.canWrite ? 'Chỉnh sửa danh mục' : 'Chi tiết danh mục') : 'Tạo danh mục'}
          description={isEditMode ? 'Update its hierarchy, presentation, and visibility.' : 'Create a place for customers to browse related products.'}
          actions={
            <Button variant="secondary" size="sm" onClick={() => void requestNavigation(routes.categories.list)} leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Về danh mục
            </Button>
          }
        />

        {isEditMode && isLoading && <SkeletonForm fields={7} />}
        {isNotFound && <NotFoundState title="Không tìm thấy danh mục" message="Danh mục không tồn tại hoặc đã bị xóa." />}
        {isEditMode && isError && !isNotFound && <ErrorCard onRetry={() => void refetch()} />}
        {access.isLoading && <SkeletonForm fields={4} />}
        {access.isError && <ErrorCard onRetry={() => void access.refetch()} />}
        {!isEditMode && !access.canWrite && !access.isLoading && !access.isError && <ForbiddenState />}
        {isEditMode && category && !access.canWrite && !access.isLoading && (
          <p role="status" className="text-sm text-muted">Bạn chỉ có quyền xem danh mục này.</p>
        )}
        {(!access.isLoading && ((isEditMode && !isError && category) || (!isEditMode && access.canWrite))) && (
          <CategoryForm
            category={category}
            categories={parentCategoryData?.items ?? []}
            isSubmitting={isSubmitting || !access.canWrite}
            onUploadingChange={setIsUploading}
            onSubmit={handleSubmit}
            onDirtyChange={setIsDirty}
          />
        )}
        {access.canWrite && (!isEditMode || Boolean(category)) && (
          <FormFooter status={isDirty ? 'Có thay đổi chưa lưu' : isEditMode ? 'Đã lưu' : 'Sẵn sàng tạo'}>
              <Button type="button" variant="secondary" onClick={() => void requestNavigation(routes.categories.list)} disabled={isSubmitting || isUploading}>Hủy</Button>
              <Button type="submit" form="category-form" isLoading={isSubmitting} disabled={isSubmitting || isUploading}>{isSubmitting ? 'Đang lưu…' : isUploading ? 'Đang tải ảnh lên…' : isEditMode ? 'Lưu thay đổi' : 'Tạo danh mục'}</Button>
          </FormFooter>
        )}
      </div>
    </AdminLayout>
  );
}
