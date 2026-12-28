import { useEffect, useState } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { slugify } from '@/shared/utils/slugify';
import { brandSchema, type BrandFormValues } from '../schemas/brandSchema';
import type { Brand } from '../types/brand.types';
import { ImageUploadField } from '@/shared/media/ImageUploadField';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

interface BrandFormProps {
  open: boolean;
  onClose: () => void;
  brand?: Brand;
  isSubmitting: boolean;
  onSubmit: (values: BrandFormValues) => void;
}

export function BrandForm({ open, onClose, brand, isSubmitting, onSubmit }: BrandFormProps) {
  const isEditMode = brand !== undefined;
  const [isUploading, setIsUploading] = useState(false);

  const form = useForm<BrandFormValues>({
    resolver: zodResolver(brandSchema),
    defaultValues: {
      name: '',
      slug: '',
      description: '',
      logoUrl: null,
      logoStorageKey: null,
      status: 'ACTIVE',
    },
  });

  useEffect(() => {
    if (open) {
      if (brand) {
        form.reset({
          name: brand.name,
          slug: brand.slug,
          description: brand.description ?? '',
          logoUrl: brand.logoUrl ?? null,
          logoStorageKey: brand.logoStorageKey ?? null,
          status: brand.status,
        });
      } else {
        form.reset({ name: '', slug: '', description: '', logoUrl: null, logoStorageKey: null, status: 'ACTIVE' });
      }
    }
  }, [open, brand, form]);

  // Auto-generate slug from name in create mode only
  useEffect(() => {
    if (isEditMode) return;
    const subscription = form.watch((values, { name: fieldName }) => {
      if (fieldName === 'name') {
        form.setValue('slug', slugify(values.name ?? ''), { shouldValidate: false });
      }
    });
    return () => subscription.unsubscribe();
  }, [form, isEditMode]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditMode ? 'Chỉnh sửa thương hiệu' : 'Tạo thương hiệu'}
      size="md"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting || isUploading}>
            Hủy
          </Button>
          <Button type="submit" form="brand-form" isLoading={isSubmitting} disabled={isSubmitting || isUploading}>
            {isSubmitting ? 'Đang lưu…' : isUploading ? 'Đang tải ảnh lên…' : isEditMode ? 'Lưu thay đổi' : 'Tạo thương hiệu'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="brand-form"
          onSubmit={(event) => {
            void form.handleSubmit(onSubmit)(event);
          }}
          noValidate
        >
          <div className="space-y-4">
            <FormField
              name="name"
              label="Tên"
              required
              placeholder="Ví dụ: LOCEN Studio"
              disabled={isSubmitting}
            />
            <FormField
              name="slug"
              label="Đường dẫn định danh"
              required
              placeholder="Ví dụ: locen-studio"
              hint="Phần định danh trong địa chỉ trang, tự tạo từ tên khi thêm mới."
              disabled={isSubmitting}
            />
            <FormField
              name="description"
              label="Mô tả"
              multiline
              rows={3}
              placeholder="Nhập mô tả nếu có…"
              disabled={isSubmitting}
            />
            <ImageUploadField purpose="BRAND_LOGO" label="Logo thương hiệu" url={form.watch('logoUrl')} storageKey={form.watch('logoStorageKey')} disabled={isSubmitting} onUploadingChange={setIsUploading} onChange={(asset) => {
              form.setValue('logoStorageKey', asset?.storageKey || null, { shouldDirty: true });
              form.setValue('logoUrl', asset ? (asset.storageKey ? null : asset.mediaUrl) : '', { shouldDirty: true });
            }} />
            {isEditMode && (
              <FormSelect
                name="status"
                label="Trạng thái"
                required
                options={STATUS_OPTIONS}
                disabled={isSubmitting}
              />
            )}
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
