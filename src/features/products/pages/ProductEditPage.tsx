import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { ForbiddenState } from '@/shared/components/feedback/ForbiddenState';
import { FormFooter } from '@/shared/components/form/FormFooter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Layers } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { SkeletonForm } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { toast } from '@/shared/stores/uiStore';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { AppError } from '@/shared/types/api.types';
import { routes } from '@/constants/routes';
import { useProduct } from '../hooks/useProduct';
import { useCreateProduct } from '../hooks/useCreateProduct';
import { useUpdateProduct } from '../hooks/useUpdateProduct';
import { useCategoryOptions, useBrandOptions } from '../hooks/useCatalogOptions';
import { ProductResetPolicy } from '../components/ProductResetPolicy';
import { ProductForm } from '../components/ProductForm';
import { ProductMediaSection } from '../components/ProductMediaSection';
import { ProductDraftPreview } from '../components/ProductDraftPreview';
import type { ProductFormValues } from '../schemas/productSchema';

export function ProductEditPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { confirm } = useConfirmDialog();
  const [isFormDirty, setIsFormDirty] = useState(false);
  const [formEpoch, setFormEpoch] = useState(0);

  const isEditMode = id !== undefined;
  const productId = isEditMode ? id : undefined;

  const { data: product, isLoading, isError, error, refetch } = useProduct(productId);
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct(productId);
  const { data: categories = [] } = useCategoryOptions();
  const { data: brands = [] } = useBrandOptions();

  const isSubmitting = createProduct.isPending || updateProduct.isPending;

  const requestNavigation = async (target: string) => {
    if (isFormDirty) {
      const confirmed = await confirm({
        title: 'Hủy thay đổi chưa lưu?',
        description: 'Thông tin sản phẩm chưa được lưu.',
        confirmLabel: 'Hủy thay đổi',
        variant: 'destructive',
      });
      if (!confirmed) return;
    }
    navigate(target);
  };

  const handleSubmit = async (values: ProductFormValues, writeVersion?: string) => {
    const payload = {
      ...(values.returnPolicy ? { returnPolicy: values.returnPolicy } : {}),
      name: values.name,
      slug: values.slug,
      brandId: values.brandId ?? null,
      categoryIds: values.categoryIds,
      shortDescription: values.shortDescription,
      description: values.description,
      status: values.status,
      featured: values.featured,
    };

    try {
      if (isEditMode) {
        const saved = await updateProduct.mutateAsync({ ...payload, ...(writeVersion ? { writeVersion } : {}) });
        toast.success('Đã lưu sản phẩm.');
        return saved;
      } else {
        const created = await createProduct.mutateAsync(payload);
        toast.success('Đã tạo sản phẩm.');
        navigate(routes.products.edit(created.id), { replace: true });
      }
    } catch (err) {
      if (err instanceof AppError) {
        if (err.code === 'CONCURRENT_MODIFICATION') {
          toast.error('Sản phẩm đã thay đổi. Hãy hủy thay đổi và mở lại dữ liệu mới nhất.');
          void refetch();
        } else if (err.code === 'CONFLICT') {
          toast.error('Tên hoặc đường dẫn định danh này đã tồn tại.');
        } else if (err.fieldErrors?.length) {
          // Re-throw so ProductForm can map field errors
          throw err;
        } else {
          toast.error(getAdminErrorMessage(err, 'Không lưu được sản phẩm. Vui lòng thử lại.'));
        }
      } else {
        toast.error('Không lưu được sản phẩm. Vui lòng thử lại.');
      }
      throw err;
    }
  };

  const isNotFound =
    isEditMode && isError && error instanceof AppError && error.code === 'PRODUCT_NOT_FOUND';
  const breadcrumbLabel = isEditMode
    ? isNotFound
      ? 'Không tìm thấy'
      : (product?.name ?? 'Đang tải…')
    : undefined;

  useBreadcrumbLabel(productId ? routes.products.detail(productId) : undefined, breadcrumbLabel);

  if (isEditMode && isLoading) {
    return (
      <AdminLayout>
        <div className="p-6">
          <SkeletonForm fields={8} />
        </div>
      </AdminLayout>
    );
  }

  if (error instanceof AppError && error.code === 'FORBIDDEN') {
    return <AdminLayout><ForbiddenState /></AdminLayout>;
  }

  if (isNotFound) {
    return (
      <AdminLayout>
        <div className="p-6">
          <NotFoundState
            title="Không tìm thấy sản phẩm"
            message="Sản phẩm không tồn tại hoặc đã bị xóa."
          />
        </div>
      </AdminLayout>
    );
  }

  if (isEditMode && isError) {
    return (
      <AdminLayout>
        <div className="p-6">
          <ErrorCard onRetry={() => void refetch()} />
        </div>
      </AdminLayout>
    );
  }

  const showNoVariantsWarning =
    isEditMode &&
    (product?.activeVariantCount ??
      product?.variants.filter((variant) => variant.status === 'ACTIVE').length ??
      0) === 0;

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title={isEditMode ? 'Chỉnh sửa sản phẩm' : 'Tạo sản phẩm'}
          actions={
            isEditMode && productId ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void requestNavigation(routes.products.detail(productId))}
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                >
                  Về chi tiết
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void requestNavigation(routes.products.variants(productId))}
                  leftIcon={<Layers className="h-4 w-4" />}
                >
                  Quản lý biến thể
                </Button>
              </>
            ) : undefined
          }
        />

        <ProductForm
          key={`${productId ?? 'create'}:${formEpoch}`}
          policyAction={isEditMode && product ? <ProductResetPolicy product={product} disabled={isFormDirty || isSubmitting} onSaved={() => { setFormEpoch(n => n + 1); requestAnimationFrame(() => document.getElementById('product-return-policy-heading')?.focus()); }} /> : undefined}
          product={isEditMode ? product : undefined}
          brands={brands}
          categories={categories}
          isSubmitting={isSubmitting}
          onSubmit={handleSubmit}
          onCancel={() =>
            void requestNavigation(
              isEditMode && productId ? routes.products.detail(productId) : routes.products.list,
            )
          }
          showNoVariantsWarning={showNoVariantsWarning}
          onDirtyChange={setIsFormDirty}
          aside={
            isEditMode && product ? (
              <ProductDraftPreview product={product} brands={brands} categories={categories} />
            ) : undefined
          }
        />

        {isEditMode && product && (
          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="mb-6 flex flex-col gap-2 border-b border-gray-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Thư viện hình ảnh và video</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Thay đổi tại đây được lưu riêng khỏi biểu mẫu sản phẩm.
                </p>
              </div>
              <Badge variant="info">Lưu riêng</Badge>
            </div>
            <ProductMediaSection
              key={product.id}
              productId={product.id}
              media={product.media}
              variants={product.variants}
              disabled={isSubmitting}
            />
          </section>
        )}
        {isEditMode && isFormDirty && productId && (
          <FormFooter status="Có thay đổi chưa lưu">
              <Button
                type="button"
                variant="secondary"
                onClick={() => void requestNavigation(routes.products.detail(productId))}
                disabled={isSubmitting}
              >
                Hủy thay đổi
              </Button>
              <Button type="submit" form="product-edit-form" isLoading={isSubmitting}>
                Lưu thay đổi
              </Button>
          </FormFooter>
        )}
      </div>
    </AdminLayout>
  );
}
