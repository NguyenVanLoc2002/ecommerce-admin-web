import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect } from 'react';
import { useFieldArray, useForm, FormProvider, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { AppError } from '@/shared/types/api.types';
import { Input } from '@/shared/components/ui/Input';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { productAttributeSchema, type ProductAttributeFormValues } from '../schemas/productAttributeSchema';
import { ProductAttributeType, type ProductAttribute } from '../types/productAttribute.types';

const TYPE_OPTIONS = [
  { value: ProductAttributeType.VARIANT, label: 'Biến thể' },
  { value: ProductAttributeType.DESCRIPTIVE, label: 'Mô tả' },
];

interface ProductAttributeFormProps {
  attribute?: ProductAttribute;
  isSubmitting: boolean;
  onSubmit: (values: ProductAttributeFormValues) => Promise<void>;
  onDirtyChange?: (isDirty: boolean) => void;
}

function normalizeFieldPath(field: string): string {
  return field.replace(/\[(\d+)\]/g, '.$1');
}

export function ProductAttributeForm({
  attribute,
  isSubmitting,
  onSubmit,
  onDirtyChange,
}: ProductAttributeFormProps) {
  const form = useForm<ProductAttributeFormValues>({
    resolver: zodResolver(productAttributeSchema),
    defaultValues: {
      name: attribute?.name ?? '',
      code: attribute?.code ?? '',
      type: attribute?.type ?? ProductAttributeType.VARIANT,
      values: attribute?.values.map((value) => ({
        id: value.id,
        value: value.value,
        displayValue: value.displayValue ?? '',
      })) ?? [],
    },
  });

  const {
    control,
    register,
    formState: { errors, isDirty },
    setError,
    clearErrors,
  } = form;

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'values',
  });

  useEffect(() => {
    clearErrors();

    if (attribute) {
      form.reset({
        name: attribute.name,
        code: attribute.code,
        type: attribute.type,
        values: attribute.values.map((value) => ({
          id: value.id,
          value: value.value,
          displayValue: value.displayValue ?? '',
        })),
      });
      return;
    }

    form.reset({
      name: '',
      code: '',
      type: ProductAttributeType.VARIANT,
      values: [],
    });
  }, [attribute, clearErrors, form]);

  useBeforeUnload(isDirty);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const rootError = errors.root?.server?.message;

  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();

    try {
      await onSubmit(values);
      form.reset(values);
    } catch (error) {
      if (error instanceof AppError) {
        if (error.code === 'PRODUCT_ATTRIBUTE_CODE_ALREADY_EXISTS') {
          setError('code', { message: 'Mã thuộc tính đã tồn tại.' });
          return;
        }

        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(normalizeFieldPath(field) as Path<ProductAttributeFormValues>, { message: getAdminFieldErrorMessage(message) });
          });
          return;
        }

        setError('root.server', { message: getAdminErrorMessage(error, 'Không thể lưu thuộc tính sản phẩm.') });
        return;
      }

      setError('root.server', { message: 'Không lưu được thuộc tính. Vui lòng thử lại.' });
    }
  });

  return (
    <FormProvider {...form}>
      <form id="product-attribute-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="space-y-6">
            {rootError && (
              <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                {rootError}
              </div>
            )}

          <section className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="mb-6 border-b border-gray-100 pb-5">
              <h2 className="text-base font-semibold text-gray-900">Thông tin thuộc tính</h2>
              <p className="mt-1 text-sm text-gray-500">
                Đặt tên, mã hệ thống và loại thuộc tính.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                name="name"
                label="Tên"
                required
                placeholder="Ví dụ: Màu sắc"
                disabled={isSubmitting}
              />
              <FormField
                name="code"
                label="Mã"
                required
                placeholder="Ví dụ: MAU_SAC"
                hint="Hệ thống chuẩn hóa mã thành chữ in hoa và dấu gạch dưới."
                disabled={isSubmitting}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect
                name="type"
                label="Loại"
                required
                options={TYPE_OPTIONS}
                disabled={isSubmitting}
              />
              <p className="self-end pb-1 text-xs leading-5 text-gray-500">
                Thuộc tính biến thể dùng để chọn phiên bản. Thuộc tính mô tả bổ sung thông tin sản phẩm.
              </p>
            </div>
          </section>

          <section className="min-w-0 max-w-full overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="flex flex-col gap-4 border-b border-gray-100 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Giá trị ({fields.length})</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Thêm giá trị để chọn khi cấu hình sản phẩm.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => append({ value: '', displayValue: '' }, { shouldFocus: true })}
                disabled={isSubmitting}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Thêm giá trị
              </Button>
            </div>

            {fields.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-gray-500">
                Chưa có giá trị. Ví dụ: Trắng, Đen hoặc XL.
              </div>
            ) : (
              <div className="relative max-w-full overflow-x-auto">
                <table className="min-w-[42rem] w-full border-collapse text-left">
                  <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <tr>
                      <th scope="col" className="w-12 px-6 py-3">#</th>
                      <th scope="col" className="px-3 py-3">Giá trị <span className="text-danger-500">*</span></th>
                      <th scope="col" className="px-3 py-3">Tên hiển thị</th>
                      <th scope="col" className="w-16 px-3 py-3"><span className="sr-only">Thao tác</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {fields.map((field, index) => {
                    const valueError = errors.values?.[index]?.value?.message;
                    const displayValueError = errors.values?.[index]?.displayValue?.message;

                    return (
                        <tr key={field.id} className="align-top">
                          <td className="px-6 py-4 text-sm tabular-nums text-gray-500">{index + 1}</td>
                          <td className="px-3 py-3">
                          <Input
                            aria-label={`Giá trị ${index + 1}`}
                            placeholder="Ví dụ: TRANG"
                            disabled={isSubmitting}
                            error={Boolean(valueError)}
                            {...register(`values.${index}.value`)}
                          />
                          {valueError && (
                            <p className="mt-1.5 text-xs text-danger-600">{valueError}</p>
                          )}
                          </td>
                          <td className="px-3 py-3">
                          <Input
                            aria-label={`Tên hiển thị ${index + 1}`}
                            placeholder="Ví dụ: Trắng"
                            disabled={isSubmitting}
                            error={Boolean(displayValueError)}
                            {...register(`values.${index}.displayValue`)}
                          />
                          {displayValueError && (
                            <p className="mt-1.5 text-xs text-danger-600">{displayValueError}</p>
                          )}
                          </td>
                          <td className="px-3 py-3">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => remove(index)}
                            disabled={isSubmitting}
                            aria-label={`Xóa giá trị ${index + 1}`}
                            className="text-gray-400 hover:text-danger-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          </td>
                        </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </form>
    </FormProvider>
  );
}
