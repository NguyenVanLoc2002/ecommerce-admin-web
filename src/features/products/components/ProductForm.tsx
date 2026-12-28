import { getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useMemo, useRef } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle } from 'lucide-react';
import { FormField } from '@/shared/components/form/FormField';
import { RETURN_POLICY_OPTIONS } from '@/shared/types/returnPolicy';
import { FormFooter } from '@/shared/components/form/FormFooter';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { FormToggle } from '@/shared/components/form/FormToggle';
import { FormMultiSelect } from '@/shared/components/form/FormMultiSelect';
import { Button } from '@/shared/components/ui/Button';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { slugify } from '@/shared/utils/slugify';
import { AppError } from '@/shared/types/api.types';
import { productSchema, type ProductFormValues } from '../schemas/productSchema';
import { ProductPolicySummary } from './ProductPolicySummary';
import type { Product, BrandOption, CategoryOption } from '../types/product.types';

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'PUBLISHED', label: 'Đã xuất bản' },
  { value: 'ARCHIVED', label: 'Lưu trữ' },
];

interface ProductFormProps {
  product?: Product;
  brands: BrandOption[];
  categories: CategoryOption[];
  isSubmitting: boolean;
  onSubmit: (values: ProductFormValues, writeVersion?: string) => Promise<Product | void>;
  policyAction?: React.ReactNode;
  onCancel: () => void;
  showNoVariantsWarning?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  aside?: React.ReactNode;
}

export function ProductForm({
  product,
  brands,
  categories,
  isSubmitting,
  onSubmit,
  onCancel,
  showNoVariantsWarning,
  onDirtyChange,
  aside,
  policyAction,
}: ProductFormProps) {
  const isEditMode = product !== undefined;
  const version = useRef(product?.writeVersion);

  const defaultValues: ProductFormValues = {
    returnPolicy: '',
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    brandId: product?.brand?.id ?? null,
    categoryIds: product?.categories.map((c) => c.id) ?? [],
    shortDescription: product?.shortDescription ?? '',
    description: product?.description ?? '',
    status: product?.status ?? 'DRAFT',
    featured: product?.featured ?? false,
  };

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues,
  });

  const isDirty = form.formState.isDirty;
  useBeforeUnload(isDirty);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => onDirtyChange?.(false);
  }, [onDirtyChange]);

  // Auto-generate slug from name in create mode only
  const nameValue = form.watch('name');
  useEffect(() => {
    if (!isEditMode && nameValue) {
      form.setValue('slug', slugify(nameValue), { shouldValidate: false });
    }
  }, [nameValue, isEditMode, form]);

  const brandOptions = useMemo(
    () => [
      { value: '', label: 'Chưa chọn thương hiệu' },
      ...brands.map((b) => ({ value: String(b.id), label: b.name })),
    ],
    [brands],
  );

  const categoryOptions = useMemo(
    () => {
      const options = new Map(categories.map((c) => [c.id, { value: c.id, label: c.name }]));
      // Preserve linked categories absent from the paged picker (e.g. inactive).
      for (const c of product?.categories ?? []) {
        if (!options.has(c.id)) options.set(c.id, { value: c.id, label: c.name });
      }
      return [...options.values()];
    },
    [categories, product?.categories],
  );

  const handleSubmit = async (values: ProductFormValues) => {
    try {
      const saved = await onSubmit(values, version.current);
      if (saved?.writeVersion) version.current = saved.writeVersion;
      form.reset({ ...values, returnPolicy: '' });
    } catch (error) {
      if (error instanceof AppError && error.fieldErrors?.length) {
        error.fieldErrors.forEach(({ field, message }) => {
          form.setError(field as keyof ProductFormValues, { message: getAdminFieldErrorMessage(message) });
        });
      }
    }
  };

  const handleSaveAndPublish = () => {
    form.setValue('status', 'PUBLISHED', { shouldDirty: true, shouldValidate: true });
    void form.handleSubmit(handleSubmit)();
  };

  const watchedStatus = form.watch('status');
  const showPublishWarning = showNoVariantsWarning && watchedStatus === 'PUBLISHED';

  return (
    <FormProvider {...form}>
      <form
        id="product-edit-form"
        onSubmit={(event) => void form.handleSubmit(handleSubmit)(event)}
        noValidate
      >
        <div className={aside ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}>
          <div className="min-w-0 space-y-5">
          {showPublishWarning && (
            <div className="flex items-start gap-3 rounded-lg border border-warning-300 bg-warning-50 px-4 py-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" aria-hidden />
              <p className="text-sm text-warning-800">
                Sản phẩm chưa có biến thể hoạt động nên khách chưa thể mua.
              </p>
            </div>
          )}

          {/* Basic Info */}
          <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink">
              Thông tin sản phẩm
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                name="name"
                label="Tên sản phẩm"
                required
                placeholder="Ví dụ: Áo thun trắng"
                disabled={isSubmitting}
              />
              <FormField
                name="slug"
                label="Đường dẫn định danh"
                required
                placeholder="ao-thun-trang"
                hint="Phần định danh trong địa chỉ trang, tự tạo từ tên khi thêm mới."
                disabled={isSubmitting}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormSelect
                name="brandId"
                label="Thương hiệu"
                placeholder="Chọn thương hiệu"
                options={brandOptions}
                disabled={isSubmitting}
              />
              <FormMultiSelect
                name="categoryIds"
                label="Danh mục"
                placeholder="Chọn danh mục"
                options={categoryOptions}
                disabled={isSubmitting}
              />
            </div>
            <FormField
              name="shortDescription"
              label="Mô tả ngắn"
              multiline
              rows={2}
              placeholder="Tóm tắt sản phẩm, tối đa 300 ký tự"
              hint="Hiển thị trên thẻ sản phẩm và kết quả tìm kiếm."
              disabled={isSubmitting}
            />
            <FormField
              name="description"
              label="Mô tả chi tiết"
              multiline
              rows={6}
              placeholder="Nhập mô tả chi tiết…"
              disabled={isSubmitting}
            />
          </section>

          {/* Status & Settings */}
          <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink">
              Trạng thái và thiết lập
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormSelect
                name="status"
                label="Trạng thái"
                required
                options={STATUS_OPTIONS}
                disabled={isSubmitting}
              />
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-gray-700">Nổi bật</label>
                <div className="flex h-9 items-center">
                  <FormToggle
                    name="featured"
                    label="Hiển thị ở mục nổi bật"
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 id="product-return-policy-heading" tabIndex={-1} className="text-base font-semibold text-ink">Chính sách đổi trả</h2>
            {product && <ProductPolicySummary product={product} />}
            <FormSelect
              name="returnPolicy"
              label={isEditMode ? 'Thiết lập chính sách riêng' : 'Chính sách riêng'}
              disabled={isSubmitting}
              options={[
                { value: '', label: isEditMode ? 'Giữ nguyên cấu hình đã lưu' : 'Chưa cấu hình chính sách riêng' },
                ...RETURN_POLICY_OPTIONS,
              ]}
            />
            {isEditMode && product?.rawReturnPolicy === undefined && <p className="text-sm text-muted">API chưa cung cấp giá trị cấu hình riêng, nguồn áp dụng hoặc thao tác đặt lại kế thừa.</p>}
            {policyAction}
          </section>

          {!isEditMode && (
            <FormFooter>
              <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
                Hủy
              </Button>
              <Button type="submit" isLoading={isSubmitting}>
                {isSubmitting ? 'Đang lưu…' : 'Tạo sản phẩm'}
              </Button>
              <Button type="button" variant="secondary" onClick={handleSaveAndPublish} disabled={isSubmitting}>
                Lưu và xuất bản
              </Button>
            </FormFooter>
          )}

          </div>
          {aside}
        </div>
      </form>
    </FormProvider>
  );
}
