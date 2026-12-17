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
import { AppError } from '@/shared/types/api.types';
import { ProductAttributeForm } from '../components/ProductAttributeForm';
import { useCreateProductAttribute } from '../hooks/useCreateProductAttribute';
import { useProductAttribute } from '../hooks/useProductAttribute';
import { useUpdateProductAttribute } from '../hooks/useUpdateProductAttribute';
import type { ProductAttributeFormValues } from '../schemas/productAttributeSchema';

export function ProductAttributeEditPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { confirm } = useConfirmDialog();
  const [isDirty, setIsDirty] = useState(false);
  const isEditMode = id !== undefined;
  const { data: attribute, isLoading, isError, error, refetch } = useProductAttribute(id);
  const createAttribute = useCreateProductAttribute();
  const updateAttribute = useUpdateProductAttribute();
  const isSubmitting = createAttribute.isPending || updateAttribute.isPending;
  const isNotFound =
    isEditMode && isError && error instanceof AppError && error.code === 'PRODUCT_ATTRIBUTE_NOT_FOUND';

  useBreadcrumbLabel(
    id ? routes.productAttributes.edit(id) : undefined,
    isEditMode ? (isNotFound ? 'Không tìm thấy' : (attribute?.name ?? 'Đang tải…')) : undefined,
  );

  const requestNavigation = async (target: string) => {
    if (isDirty) {
      const confirmed = await confirm({
        title: 'Hủy thay đổi chưa lưu?',
        description: 'Your product attribute changes have not been saved.',
        confirmLabel: 'Hủy thay đổi',
        variant: 'destructive',
      });
      if (!confirmed) return;
    }
    navigate(target);
  };

  const handleSubmit = async (values: ProductAttributeFormValues) => {
    const payload = {
      name: values.name.trim(),
      code: values.code.trim(),
      type: values.type,
      values: values.values.map((entry) => ({
        ...(entry.id ? { id: entry.id } : {}),
        value: entry.value.trim(),
        displayValue: entry.displayValue?.trim() || null,
      })),
    };

    if (attribute) {
      await updateAttribute.mutateAsync({ id: attribute.id, body: payload });
      toast.success('Product attribute updated.');
      return;
    }

    const created = await createAttribute.mutateAsync(payload);
    toast.success('Product attribute created.');
    navigate(routes.productAttributes.edit(created.id), { replace: true });
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title={isEditMode ? 'Chỉnh sửa thuộc tính' : 'Tạo thuộc tính'}
          description={
            isEditMode
              ? 'Update the attribute definition and its selectable values.'
              : 'Create a reusable attribute for your product catalog.'
          }
          actions={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void requestNavigation(routes.productAttributes.list)}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to attributes
            </Button>
          }
        />

        {isEditMode && isLoading && <SkeletonForm fields={7} />}
        {isNotFound && (
          <NotFoundState
            title="Không tìm thấy thuộc tính"
            message="Thuộc tính không tồn tại hoặc đã bị xóa."
          />
        )}
        {isEditMode && isError && !isNotFound && <ErrorCard onRetry={() => void refetch()} />}

        {(!isEditMode || (!isLoading && !isError && attribute)) && (
          <ProductAttributeForm
            attribute={attribute}
            isSubmitting={isSubmitting}
            onSubmit={handleSubmit}
            onDirtyChange={setIsDirty}
          />
        )}
        {(!isEditMode || Boolean(attribute)) && (
          <FormFooter status={isDirty ? 'Có thay đổi chưa lưu' : isEditMode ? 'Đã lưu' : 'Sẵn sàng tạo'}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void requestNavigation(routes.productAttributes.list)}
                disabled={isSubmitting}
              >
                Hủy
              </Button>
              <Button type="submit" form="product-attribute-form" isLoading={isSubmitting}>
                {isSubmitting ? 'Đang lưu…' : isEditMode ? 'Lưu thay đổi' : 'Create attribute'}
              </Button>
          </FormFooter>
        )}
      </div>
    </AdminLayout>
  );
}
