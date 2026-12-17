import { useEffect, useMemo } from 'react';
import { useForm, FormProvider, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useNavigate } from 'react-router-dom';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { FormToggle } from '@/shared/components/form/FormToggle';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { AppError } from '@/shared/types/api.types';
import { VariantStatus } from '@/shared/types/enums';
import { routes } from '@/constants/routes';
import { variantSchema, type VariantFormValues } from '../schemas/variantSchema';
import type { ProductVariant, VariantAttributeDefinition } from '../types/product.types';
import {
  buildVariantNamePreview,
  getSelectableVariantAttributes,
  matchesGeneratedVariantName,
} from '../utils/variantForm';

const STATUS_OPTIONS = Object.values(VariantStatus).map((status) => ({
  value: status,
  label: status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động',
}));

const WEIGHT_PRESETS = [180, 250, 350, 500, 700];

interface VariantFormProps {
  open: boolean;
  onClose: () => void;
  variant?: ProductVariant;
  attributes: VariantAttributeDefinition[];
  isAttributesLoading: boolean;
  isAttributesError: boolean;
  onRetryAttributes: () => void;
  isSubmitting: boolean;
  onSubmit: (values: VariantFormValues) => Promise<void>;
}

function normalizeFieldPath(field: string): string {
  return field.replace(/\[(\d+)\]/g, '.$1');
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      {description && <p className="mt-1 text-xs text-gray-500">{description}</p>}
    </div>
  );
}

export function VariantForm({
  open,
  onClose,
  variant,
  attributes,
  isAttributesLoading,
  isAttributesError,
  onRetryAttributes,
  isSubmitting,
  onSubmit,
}: VariantFormProps) {
  const navigate = useNavigate();
  const { confirm } = useConfirmDialog();
  const isEditMode = variant !== undefined;

  const form = useForm<VariantFormValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: {
      sku: '',
      autoGenerateSku: true,
      barcode: '',
      autoGenerateBarcode: false,
      variantName: '',
      autoGenerateVariantName: true,
      basePrice: undefined,
      salePrice: null,
      compareAtPrice: null,
      weightGram: null,
      status: VariantStatus.ACTIVE,
      attributeValueIds: [],
    },
  });

  const {
    clearErrors,
    formState: { errors, isDirty },
    setError,
    setValue,
    watch,
  } = form;

  const selectedAttributeValueIds = watch('attributeValueIds');
  const autoGenerateVariantName = watch('autoGenerateVariantName');
  const autoGenerateSku = watch('autoGenerateSku');
  const autoGenerateBarcode = watch('autoGenerateBarcode');
  const selectedWeight = watch('weightGram');

  const activeAttributes = useMemo(
    () => getSelectableVariantAttributes(attributes),
    [attributes],
  );

  const generatedVariantName = useMemo(
    () => buildVariantNamePreview(activeAttributes, selectedAttributeValueIds),
    [activeAttributes, selectedAttributeValueIds],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    clearErrors();

    if (variant) {
      form.reset({
        sku: variant.sku ?? '',
        autoGenerateSku: !variant.sku,
        barcode: variant.barcode ?? '',
        autoGenerateBarcode: false,
        variantName: variant.variantName ?? '',
        autoGenerateVariantName: matchesGeneratedVariantName(variant, activeAttributes),
        basePrice: variant.basePrice,
        salePrice: variant.salePrice,
        compareAtPrice: variant.compareAtPrice,
        weightGram: variant.weightGram,
        status: variant.status,
        attributeValueIds: variant.attributes.map((attribute) => attribute.valueId),
      });
      return;
    }

    form.reset({
      sku: '',
      autoGenerateSku: true,
      barcode: '',
      autoGenerateBarcode: false,
      variantName: '',
      autoGenerateVariantName: true,
      basePrice: undefined,
      salePrice: null,
      compareAtPrice: null,
      weightGram: null,
      status: VariantStatus.ACTIVE,
      attributeValueIds: [],
    });
  }, [activeAttributes, clearErrors, form, open, variant]);

  useEffect(() => {
    if (!autoGenerateVariantName) {
      return;
    }

    setValue('variantName', generatedVariantName, {
      shouldDirty: false,
      shouldValidate: false,
    });
  }, [autoGenerateVariantName, generatedVariantName, setValue]);

  const rootError = errors.root?.server?.message;
  const attributeError = errors.attributeValueIds?.message;

  const handleAttributeSelection = (attribute: VariantAttributeDefinition, valueId: string) => {
    const attributeValueIdSet = new Set(attribute.values.map((value) => value.id));
    const currentValueId = selectedAttributeValueIds.find((id) => attributeValueIdSet.has(id));
    const nextValueIds = selectedAttributeValueIds.filter((id) => !attributeValueIdSet.has(id));

    if (currentValueId !== valueId) {
      nextValueIds.push(valueId);
    }

    setValue('attributeValueIds', nextValueIds, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();

    if (values.autoGenerateVariantName && !generatedVariantName.trim()) {
      setError('variantName', {
        message: 'Chọn giá trị thuộc tính hoặc tắt tạo tên biến thể tự động.',
      });
      return;
    }

    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof AppError) {
        if (error.code === 'SKU_ALREADY_EXISTS') {
          setError('sku', { message: 'SKU này đã tồn tại.' });
          return;
        }

        if (error.code === 'BARCODE_ALREADY_EXISTS') {
          setError('barcode', { message: 'Mã vạch này đã tồn tại.' });
          return;
        }

        if (error.code === 'VARIANT_COMBINATION_DUPLICATE') {
          setError('attributeValueIds', {
            message: 'Tổ hợp thuộc tính này đã có trong sản phẩm.',
          });
          return;
        }

        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(normalizeFieldPath(field) as Path<VariantFormValues>, { message });
          });
          return;
        }

        setError('root.server', { message: error.message });
        return;
      }

      setError('root.server', { message: 'Không lưu được biến thể. Vui lòng thử lại.' });
    }
  });

  const requestClose = async () => {
    if (isSubmitting) return;
    if (isDirty && !await confirm({
      title: 'Hủy thay đổi biến thể?',
      description: 'Các thay đổi chưa lưu sẽ bị mất.',
      confirmLabel: 'Hủy thay đổi',
      variant: 'destructive',
    })) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => void requestClose()}
      closeDisabled={isSubmitting}
      title={isEditMode ? 'Chỉnh sửa biến thể' : 'Thêm biến thể'}
      description="Thiết lập thông tin định danh, thuộc tính và giá."
      size="xl"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={() => void requestClose()} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" form="variant-form" isLoading={isSubmitting}>
            {isSubmitting ? 'Đang lưu…' : isEditMode ? 'Lưu thay đổi' : 'Thêm biến thể'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="variant-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-5">
            {rootError && (
              <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                {rootError}
              </div>
            )}

            <section className="space-y-4">
              <SectionHeading
                title="Thuộc tính"
                description="Mỗi thuộc tính biến thể chỉ được chọn tối đa một giá trị."
              />

              {isAttributesLoading ? (
                <div className="rounded-lg border border-gray-200 px-4 py-6 text-sm text-gray-500">
                  Loading variant attributes…
                </div>
              ) : isAttributesError ? (
                <ErrorCard
                  className="rounded-lg border border-gray-200 py-8"
                  message="Không tải được thuộc tính biến thể."
                  onRetry={onRetryAttributes}
                />
              ) : attributes.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300">
                  <EmptyState
                    title="Chưa có thuộc tính biến thể hoạt động. Hãy tạo hoặc khôi phục thuộc tính trước."
                    action={{
                      label: 'Quản lý thuộc tính',
                      onClick: () => {
                        onClose();
                        navigate(routes.productAttributes.list);
                      },
                    }}
                    className="py-10"
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {activeAttributes.map((attribute) => {
                    const selectedValueId = selectedAttributeValueIds.find((id) =>
                      attribute.values.some((value) => value.id === id),
                    );

                    return (
                      <div key={attribute.id} className="rounded-lg border border-gray-200 p-4">
                        <div className="mb-3">
                          <p className="text-sm font-medium text-gray-900">{attribute.name}</p>
                          <p className="text-xs font-mono text-gray-400">{attribute.code}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {attribute.values.map((value) => {
                            const isSelected = selectedValueId === value.id;

                            return (
                              <button
                                key={value.id}
                                type="button"
                                onClick={() => handleAttributeSelection(attribute, value.id)}
                                disabled={isSubmitting}
                                className={[
                                  'rounded-md border px-3 py-2 text-sm font-medium transition-colors',
                                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1',
                                  isSelected
                                    ? 'border-primary-300 bg-primary-50 text-primary-700'
                                    : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50',
                                  isSubmitting ? 'cursor-not-allowed opacity-60' : '',
                                ].join(' ')}
                              >
                                {value.displayValue ?? value.value}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {attributeError && <p className="text-xs text-danger-600">{attributeError}</p>}
            </section>

            <section className="space-y-4 border-t border-gray-200 pt-4">
              <SectionHeading
                title="Thông tin cơ bản"
                description="Tạo tự động hoặc nhập thông tin định danh biến thể."
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-3 rounded-lg border border-gray-200 p-4">
                  <FormToggle
                    name="autoGenerateSku"
                    label="Tự tạo SKU"
                    hint="SKU chính xác được Backend cấp khi lưu."
                    disabled={isSubmitting}
                  />
                  <FormField
                    name="sku"
                    label="SKU"
                    required={!autoGenerateSku}
                    placeholder="e.g. SHIRT-WHT-M"
                    disabled={isSubmitting || autoGenerateSku}
                  />
                </div>

                <div className="space-y-3 rounded-lg border border-gray-200 p-4">
                  <FormToggle
                    name="autoGenerateBarcode"
                    label="Tự tạo mã vạch"
                    hint="Bật tùy chọn để hệ thống tạo mã vạch khi lưu."
                    disabled={isSubmitting}
                  />
                  <FormField
                    name="barcode"
                    label="Mã vạch"
                    placeholder="Mã vạch (không bắt buộc)"
                    disabled={isSubmitting || autoGenerateBarcode}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-gray-200 p-4">
                <FormToggle
                  name="autoGenerateVariantName"
                  label="Tự tạo tên biến thể"
                  hint={
                    generatedVariantName
                      ? `Tên dự kiến: ${generatedVariantName}`
                      : 'Chọn giá trị thuộc tính để xem tên dự kiến.'
                  }
                  disabled={isSubmitting}
                />
                <div className="mt-3">
                  <FormField
                    name="variantName"
                    label="Tên biến thể"
                    required={!autoGenerateVariantName}
                    placeholder="e.g. White / M"
                    disabled={isSubmitting || autoGenerateVariantName}
                  />
                </div>
              </div>
            </section>

            <section className="space-y-4 border-t border-gray-200 pt-6">
              <SectionHeading title="Giá bán" />
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField
                  name="basePrice"
                  label="Giá gốc"
                  required
                  type="number"
                  placeholder="0"
                  disabled={isSubmitting}
                />
                <FormField
                  name="salePrice"
                  label="Giá bán"
                  type="number"
                  placeholder="Không bắt buộc"
                  disabled={isSubmitting}
                />
                <FormField
                  name="compareAtPrice"
                  label="Giá so sánh"
                  type="number"
                  placeholder="Không bắt buộc"
                  disabled={isSubmitting}
                />
              </div>
            </section>

            <section className="space-y-4 border-t border-gray-200 pt-6">
              <SectionHeading
                title="Vận chuyển"
                description="Chọn mức có sẵn hoặc nhập khối lượng."
              />
              <div className="space-y-3 rounded-lg border border-gray-200 p-4">
                <div className="flex flex-wrap gap-2">
                  {WEIGHT_PRESETS.map((preset) => {
                    const isSelected = selectedWeight === preset;

                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setValue('weightGram', preset, { shouldDirty: true, shouldValidate: true })
                        }
                        disabled={isSubmitting}
                        className={[
                          'rounded-md border px-3 py-2 text-sm font-medium transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1',
                          isSelected
                            ? 'border-primary-300 bg-primary-50 text-primary-700'
                            : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50',
                          isSubmitting ? 'cursor-not-allowed opacity-60' : '',
                        ].join(' ')}
                      >
                        {preset}g
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setValue('weightGram', null, { shouldDirty: true, shouldValidate: false })
                    }
                    disabled={isSubmitting}
                    className={[
                      'rounded-md border px-3 py-2 text-sm font-medium transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1',
                      selectedWeight != null && !WEIGHT_PRESETS.includes(selectedWeight)
                        ? 'border-primary-300 bg-primary-50 text-primary-700'
                        : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50',
                      isSubmitting ? 'cursor-not-allowed opacity-60' : '',
                    ].join(' ')}
                  >
                    Tùy chỉnh
                  </button>
                </div>
                <FormField
                  name="weightGram"
                  label="Khối lượng (g)"
                  type="number"
                  placeholder="Không bắt buộc"
                  disabled={isSubmitting}
                />
              </div>
            </section>

            <section className="space-y-4 border-t border-gray-200 pt-6">
              <SectionHeading title="Trạng thái" />
              <FormSelect
                name="status"
                label="Trạng thái"
                required
                options={STATUS_OPTIONS}
                disabled={isSubmitting}
              />
            </section>

          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
