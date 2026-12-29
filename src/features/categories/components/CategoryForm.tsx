import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useMemo } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormField } from '@/shared/components/form/FormField';
import { RETURN_POLICY_OPTIONS } from '@/shared/types/returnPolicy';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { AppError } from '@/shared/types/api.types';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { slugify } from '@/shared/utils/slugify';
import { categorySchema, type CategoryFormValues } from '../schemas/categorySchema';
import type { Category } from '../types/category.types';
import { ImageUploadField } from '@/shared/media/ImageUploadField';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

interface CategoryFormProps {
  category?: Category;
  categories: Category[];
  isSubmitting: boolean;
  onSubmit: (values: CategoryFormValues) => Promise<void>;
  onDirtyChange?: (isDirty: boolean) => void;
  onUploadingChange?: (uploading: boolean) => void;
}

function truncateId(value: string): string {
  return value.slice(0, 8);
}

export function CategoryForm({ category, categories, isSubmitting, onSubmit, onDirtyChange, onUploadingChange }: CategoryFormProps) {
  const isEditMode = category !== undefined;
  const blockedParentIds = useMemo(() => {
    const blocked = new Set<string>();
    if (!category?.id) return blocked;

    const childrenById = new Map<string, string[]>();
    for (const item of categories) {
      if (!item.parentId) continue;
      const children = childrenById.get(item.parentId) ?? [];
      children.push(item.id);
      childrenById.set(item.parentId, children);
    }

    const queue = [category.id];
    for (const id of queue) {
      if (blocked.has(id)) continue;
      blocked.add(id);
      queue.push(...(childrenById.get(id) ?? []));
    }
    return blocked;
  }, [categories, category?.id]);

  const parentOptions = useMemo(() => {
    const options = categories
      .filter((item) => !blockedParentIds.has(item.id) && !item.isDeleted)
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((item) => ({ value: item.id, label: item.name }));

    if (category?.parentId && !blockedParentIds.has(category.parentId) && !options.some((option) => option.value === category.parentId)) {
      options.unshift({ value: category.parentId, label: `Danh mục cha hiện tại (${truncateId(category.parentId)})` });
    }

    return [{ value: '', label: 'Danh mục gốc' }, ...options];
  }, [categories, blockedParentIds, category?.parentId]);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { parentId: null, name: '', slug: '', description: '', imageUrl: null, sortOrder: null, status: 'ACTIVE' },
  });
  const { formState: { errors, isDirty }, setError, clearErrors } = form;

  useEffect(() => {
    form.reset({
      returnPolicy: category?.returnPolicy ?? '',
      parentId: category?.parentId ?? null,
      name: category?.name ?? '',
      slug: category?.slug ?? '',
      description: category?.description ?? '',
      imageUrl: category?.imageUrl ?? null,
      imageStorageKey: category?.imageStorageKey ?? null,
      sortOrder: category?.sortOrder ?? null,
      status: category?.status ?? 'ACTIVE',
    });
  }, [category, form]);

  useEffect(() => {
    if (isEditMode) return;
    const subscription = form.watch((values, { name: fieldName }) => {
      if (fieldName === 'name') form.setValue('slug', slugify(values.name ?? ''), { shouldValidate: false });
    });
    return () => subscription.unsubscribe();
  }, [form, isEditMode]);

  useBeforeUnload(isDirty);
  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();
    if (values.parentId && blockedParentIds.has(values.parentId)) {
      setError('parentId', { message: 'Danh mục cha không thể là danh mục này hoặc danh mục con.' });
      return;
    }
    try {
      await onSubmit(values);
      form.reset(values);
    } catch (error) {
      if (error instanceof AppError && error.fieldErrors?.length) {
        error.fieldErrors.forEach(({ field, message }) => {
          if (field in form.getValues()) setError(field as keyof CategoryFormValues, { message: getAdminFieldErrorMessage(message) });
        });
        return;
      }
      setError('root.server', {
        message: getAdminErrorMessage(error, 'Không lưu được danh mục. Vui lòng thử lại.'),
      });
    }
  });

  return (
    <FormProvider {...form}>
      <form id="category-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="space-y-6">
          {errors.root?.server?.message && (
            <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">{errors.root.server.message}</div>
          )}
          <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink">Thông tin danh mục</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField name="name" label="Tên" required placeholder="Ví dụ: Áo khoác" disabled={isSubmitting} />
              <FormField name="slug" label="Đường dẫn định danh" required placeholder="ao-khoac" hint="Phần định danh trong địa chỉ trang, tự tạo từ tên khi thêm mới." disabled={isSubmitting} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormSelect name="parentId" label="Danh mục cha" options={parentOptions} disabled={isSubmitting} />
              <FormField name="sortOrder" label="Thứ tự" type="number" placeholder="Thứ tự hiển thị (không bắt buộc)" disabled={isSubmitting} />
              {isEditMode && <FormSelect name="status" label="Trạng thái" required options={STATUS_OPTIONS} disabled={isSubmitting} />}
            </div>
          </section>
          <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink">Nội dung hiển thị</h2>
            <div className="space-y-4">
              <ImageUploadField
                purpose="CATEGORY_IMAGE"
                label="Ảnh danh mục"
                url={form.watch('imageUrl')}
                storageKey={form.watch('imageStorageKey')}
                disabled={isSubmitting}
                onChange={(asset) => {
                  form.setValue('imageStorageKey', asset?.storageKey || null, { shouldDirty: true, shouldValidate: true });
                  form.setValue('imageUrl', asset ? (asset.storageKey ? null : asset.mediaUrl) : '', { shouldDirty: true, shouldValidate: true });
                }}
                onUploadingChange={onUploadingChange}
              />
              <FormField name="description" label="Mô tả" multiline rows={3} placeholder="Nhập mô tả nếu có…" disabled={isSubmitting} />
            </div>
          </section>
          <section className="space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink">Chính sách đổi trả</h2>
            <FormSelect
              name="returnPolicy"
              label="Chính sách riêng của danh mục"
              disabled={isSubmitting}
              options={[
                { value: '', label: 'Chưa cấu hình', disabled: Boolean(category?.returnPolicy) },
                ...RETURN_POLICY_OPTIONS,
              ]}
            />
            {category?.returnPolicy && <p className="text-sm text-muted">Có thể chọn chính sách khác. API hiện chưa hỗ trợ xóa cấu hình đã lưu.</p>}
          </section>
        </div>
      </form>
    </FormProvider>
  );
}
