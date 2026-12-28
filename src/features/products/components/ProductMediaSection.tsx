import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Image, ImageOff, Link, Pencil, Plus, Star, Trash2, Upload } from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { Toggle } from '@/shared/components/ui/Toggle';
import { SafeImage } from '@/shared/components/ui/SafeImage';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useAssetUpload } from '@/shared/media/useAssetUpload';
import { toast } from '@/shared/stores/uiStore';
import { AppError, type EntityId } from '@/shared/types/api.types';
import { useCreateProductMedia, useDeleteProductMedia, useInvalidateProductMedia, useUpdateProductMedia } from '../hooks/useProductMediaMutations';
import { productMediaSchema, type ProductMediaFormValues } from '../schemas/productMediaSchema';
import { productService } from '../services/productService';
import { getShortMediaName, getVariantLabel, sortMedia } from '../utils/productMedia';
import type { ProductMedia, ProductVariant } from '../types/product.types';

type MediaFilter = 'all' | 'product' | 'variant';

interface ProductMediaSectionProps {
  productId: EntityId;
  media: ProductMedia[];
  variants: ProductVariant[];
  disabled?: boolean;
}

const MEDIA_TYPE_OPTIONS = [
  { value: 'IMAGE', label: 'Ảnh' },
  { value: 'VIDEO', label: 'Video' },
];

const FILTERS: Array<{ value: MediaFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'product', label: 'Thư viện sản phẩm' },
  { value: 'variant', label: 'Hình ảnh và video biến thể' },
];

function getDefaultValues(media: ProductMedia[], item?: ProductMedia): ProductMediaFormValues {
  return {
    mediaUrl: item?.mediaUrl ?? '',
    mediaType: item?.mediaType ?? 'IMAGE',
    sortOrder: item?.sortOrder ?? media.length,
    primary: item?.primary ?? false,
    variantId: item?.variantId ?? '',
  };
}

export function ProductMediaSection({ productId, media, variants, disabled }: ProductMediaSectionProps) {
  const { confirm } = useConfirmDialog();
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [editingMedia, setEditingMedia] = useState<ProductMedia | undefined>();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [mediaInputMode, setMediaInputMode] = useState<'upload' | 'external'>('external');
  const { selectedFile, asset: verifiedUpload, status: uploadState, progress: uploadProgress, error: uploadError, selectFile, upload, reset: resetUpload } = useAssetUpload('CATALOG_IMAGE');
  const submission = useRef<AbortController | null>(null);
  const submittedUploadKey = useRef<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  useEffect(() => () => submission.current?.abort(), [productId]);
  useBeforeUnload(isSaving);
  const fileInput = useRef<HTMLInputElement>(null);
  const createMedia = useCreateProductMedia(productId);
  const refreshMedia = useInvalidateProductMedia(productId);
  const updateMedia = useUpdateProductMedia(productId);
  const deleteMedia = useDeleteProductMedia(productId);
  const form = useForm<ProductMediaFormValues>({
    resolver: zodResolver(productMediaSchema),
    defaultValues: getDefaultValues(media),
  });

  const productMedia = useMemo(() => sortMedia(media.filter((item) => item.variantId == null)), [media]);
  const variantMedia = useMemo(() => sortMedia(media.filter((item) => item.variantId != null)), [media]);
  const visibleMedia = filter === 'product' ? productMedia : filter === 'variant' ? variantMedia : sortMedia(media);
  const isSubmitting = createMedia.isPending || updateMedia.isPending;
  const variantOptions = [
    { value: '', label: 'Thư viện sản phẩm' },
    ...variants.map((variant) => ({ value: variant.id, label: variant.variantName || variant.sku })),
  ];

  const closeEditor = () => {
    submittedUploadKey.current = null;
    setIsEditorOpen(false);
    setEditingMedia(undefined);
    resetUpload();
    form.reset(getDefaultValues(media));
  };

  const openCreateEditor = () => {
    setEditingMedia(undefined);
    form.reset(getDefaultValues(media));
    setMediaInputMode('external');
    resetUpload();
    setIsEditorOpen(true);
  };

  const openEditEditor = (item: ProductMedia) => {
    setEditingMedia(item);
    form.reset(getDefaultValues(media, item));
    setMediaInputMode(item.storageKey ? 'upload' : 'external');
    if (item.storageKey) form.setValue('mediaUrl', 'https://upload.invalid/image');
    resetUpload();
    setIsEditorOpen(true);
  };

  const setServerErrors = (error: unknown) => {
    if (error instanceof AppError && error.fieldErrors?.length) {
      error.fieldErrors.forEach(({ field, message }) => {
        const fieldName = field === 'variantId' || field === 'mediaUrl' || field === 'mediaType'
          || field === 'sortOrder' || field === 'primary' ? field : 'root.server';
        form.setError(fieldName, { message: getAdminFieldErrorMessage(message) });
      });
      return;
    }
    form.setError('root.server', {
      message: getAdminErrorMessage(error, 'Không lưu được hình ảnh hoặc video. Vui lòng thử lại.'),
    });
  };

  const requestClose = () => {
    if (!submission.current && !isSubmitting) closeEditor();
  };

  const saveMedia = async () => {
    if (submission.current || isSubmitting) return;
    const controller = new AbortController();
    submission.current = controller;
    setIsSaving(true);
    try {
      await form.handleSubmit((values) => submitMedia(values, controller.signal))();
    } finally {
      if (submission.current === controller) {
        submission.current = null;
        if (!controller.signal.aborted) setIsSaving(false);
      }
    }
  };

  const submitMedia = async (values: ProductMediaFormValues, signal: AbortSignal) => {
    if (signal.aborted) return;
    form.clearErrors('root.server');
    let asset = verifiedUpload;
    if (mediaInputMode === 'upload' && selectedFile && !asset) {
      try {
        asset = await upload(selectedFile);
      } catch {
        return;
      }
    }
    if (signal.aborted) return;
    const storageKey = mediaInputMode === 'upload'
      ? asset?.storageKey ?? editingMedia?.storageKey
      : undefined;
    const payload = {
      ...(storageKey ? { storageKey } : { mediaUrl: values.mediaUrl.trim() }),
      mediaType: values.mediaType,
      sortOrder: values.sortOrder,
      primary: values.primary,
      variantId: values.variantId || null,
    };
    try {
      if (editingMedia) {
        await updateMedia.mutateAsync({ mediaId: editingMedia.id, body: payload });
        if (!signal.aborted) toast.success('Đã cập nhật hình ảnh hoặc video.');
      } else {
        if (storageKey && submittedUploadKey.current === storageKey) {
          const product = await productService.getById(productId);
          if (signal.aborted) return;
          if (product.media.some((item) => item.storageKey === storageKey)) {
            createMedia.reset();
            refreshMedia();
            toast.success('Bản ghi cho ảnh này đã được lưu. Có thể chỉnh sửa ảnh trong thư viện.');
            closeEditor();
            return;
          }
        }
        submittedUploadKey.current = storageKey ?? null;
        await createMedia.mutateAsync(payload);
        if (!signal.aborted) toast.success('Đã thêm hình ảnh hoặc video.');
      }
      if (!signal.aborted) closeEditor();
    } catch (error) {
      if (!signal.aborted) setServerErrors(error);
    }
  };

  const handleSetPrimary = async (item: ProductMedia) => {
    try {
      await updateMedia.mutateAsync({ mediaId: item.id, body: { primary: true } });
      toast.success('Đã cập nhật ảnh chính.');
    } catch (error) {
      toast.error(getAdminErrorMessage(error, 'Không thể đặt ảnh chính.'));
    }
  };

  const handleDelete = async (item: ProductMedia) => {
    const confirmed = await confirm({
      title: 'Gỡ hình ảnh hoặc video?',
      description: `Hình ảnh hoặc video sẽ được gỡ khỏi sản phẩm. Hệ thống xử lý việc dọn tệp lưu trữ.`,
      confirmLabel: 'Gỡ',
      variant: 'destructive',
    });
    if (!confirmed) return;
    try {
      await deleteMedia.mutateAsync(item.id);
      toast.success('Đã gỡ hình ảnh hoặc video.');
    } catch (error) {
      toast.error(getAdminErrorMessage(error, 'Không gỡ được hình ảnh hoặc video.'));
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Hình ảnh và video sản phẩm</h2>
          <p className="mt-1 text-sm text-gray-500">Thêm hình ảnh hoặc video cho sản phẩm hoặc biến thể đang hoạt động.</p>
        </div>
        <Button type="button" size="sm" onClick={openCreateEditor} disabled={disabled} leftIcon={<Plus className="h-4 w-4" />}>Thêm hình ảnh hoặc video</Button>
      </div>

      <div className="rounded-lg border border-info-200 bg-info-50 px-4 py-3 text-sm text-info-800">
        Gỡ liên kết bên ngoài chỉ xóa bản ghi khỏi danh mục. Tệp trên nguồn bên ngoài vẫn được giữ.
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc hình ảnh và video">
        {FILTERS.map((item) => {
          const active = item.value === filter;
          return <button key={item.value} type="button" onClick={() => setFilter(item.value)} aria-pressed={active} className={[
            'rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1',
            active ? 'border-primary-300 bg-primary-50 text-primary-700' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
          ].join(' ')}>{item.label}</button>;
        })}
      </div>

      <Modal
        open={isEditorOpen}
        onClose={requestClose}
        closeDisabled={isSaving || isSubmitting}
        title={editingMedia ? 'Chỉnh sửa hình ảnh hoặc video' : 'Thêm hình ảnh hoặc video'}
        size="xl"
        closeOnBackdropClick={false}
        footer={
          <>
              <Button type="button" variant="secondary" size="sm" onClick={requestClose} disabled={isSaving || isSubmitting}>Hủy</Button>
              <Button type="button" size="sm" isLoading={isSaving || isSubmitting || uploadState === 'uploading' || uploadState === 'verifying'} disabled={uploadState === 'uploading' || uploadState === 'verifying' || (mediaInputMode === 'upload' && ((!selectedFile && !editingMedia?.storageKey) || Boolean(uploadError)))} onClick={() => void saveMedia()}>{editingMedia ? 'Lưu thay đổi' : 'Thêm hình ảnh hoặc video'}</Button>
          </>
        }
      >
        {isSaving && <p role="status" className="mb-3 text-sm text-muted">Đang xử lý. Vui lòng đợi trước khi đóng.</p>}
        <FormProvider {...form}>
          <div>
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Nguồn hình ảnh hoặc video">
              <Button type="button" size="sm" variant={mediaInputMode === 'upload' ? 'primary' : 'secondary'} onClick={() => { setMediaInputMode('upload'); form.setValue('mediaUrl', 'https://upload.invalid/image'); form.setValue('mediaType', 'IMAGE'); form.clearErrors('mediaUrl'); }} disabled={isSaving || isSubmitting || uploadState === 'uploading' || uploadState === 'verifying'} leftIcon={<Upload className="h-4 w-4" />}>Tải ảnh lên</Button>
              <Button type="button" size="sm" variant={mediaInputMode === 'external' ? 'primary' : 'secondary'} onClick={() => { setMediaInputMode('external'); form.setValue('mediaUrl', editingMedia?.storageKey ? '' : editingMedia?.mediaUrl ?? ''); resetUpload(); }} disabled={isSaving || isSubmitting || uploadState === 'uploading' || uploadState === 'verifying'}>Dùng URL bên ngoài</Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              {mediaInputMode === 'external' ? <Field id="product-media-url" label="URL hình ảnh hoặc video" error={form.formState.errors.mediaUrl?.message}><Input id="product-media-url" placeholder="https://cdn.example.com/product.jpg" disabled={isSaving || isSubmitting} error={Boolean(form.formState.errors.mediaUrl)} {...form.register('mediaUrl')} /></Field> : <Field id="product-media-file" label="Tệp ảnh"><input ref={fileInput} id="product-media-file" type="file" accept="image/jpeg,image/png,image/webp" disabled={isSaving || isSubmitting || uploadState === 'uploading' || uploadState === 'verifying'} className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} />{selectedFile && <p className="text-xs text-gray-500">{selectedFile.name} · {(selectedFile.size / (1024 * 1024)).toFixed(2)} MiB</p>}{uploadState === 'uploading' && <p role="status" className="text-xs text-info-700">Đang tải ảnh lên… {uploadProgress}%</p>}{uploadState === 'verifying' && <p role="status" className="text-xs text-info-700">Đang xác minh ảnh…</p>}{uploadState === 'verified' && <p role="status" className="text-xs text-success-700">Ảnh đã tải lên và xác minh.</p>}{uploadError && <p role="alert" className="text-xs text-danger-600">{uploadError}</p>}</Field>}
              <Field id="product-media-type" label="Loại" error={form.formState.errors.mediaType?.message}><Select id="product-media-type" options={mediaInputMode === 'upload' ? MEDIA_TYPE_OPTIONS.filter((option) => option.value === 'IMAGE') : MEDIA_TYPE_OPTIONS} disabled={isSubmitting || mediaInputMode === 'upload'} error={Boolean(form.formState.errors.mediaType)} {...form.register('mediaType')} /></Field>
              <Field id="product-media-sort" label="Thứ tự" error={form.formState.errors.sortOrder?.message}><Input id="product-media-sort" type="number" min="0" disabled={isSaving || isSubmitting} error={Boolean(form.formState.errors.sortOrder)} {...form.register('sortOrder')} /></Field>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field id="product-media-variant" label="Gán cho" error={form.formState.errors.variantId?.message}><Select id="product-media-variant" options={variantOptions} disabled={isSaving || isSubmitting} error={Boolean(form.formState.errors.variantId)} {...form.register('variantId')} /></Field>
              <div className="flex items-end pb-1"><Toggle checked={form.watch('primary')} onChange={(primary) => form.setValue('primary', primary, { shouldValidate: true })} disabled={isSaving || isSubmitting} label="Đặt làm ảnh chính" /></div>
            </div>
            {form.formState.errors.primary?.message && <p className="mt-2 text-xs text-danger-600">{form.formState.errors.primary.message}</p>}
            {form.formState.errors.root?.server?.message && <p className="mt-2 text-sm text-danger-700">{form.formState.errors.root.server.message}</p>}

          </div>
        </FormProvider>
      </Modal>

      {visibleMedia.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300"><div className="flex flex-col items-center justify-center px-4 py-10 text-center">
          <div className="mb-4 text-gray-300"><Image className="h-10 w-10" /></div><h3 className="text-sm font-semibold text-gray-900">Chưa có hình ảnh hoặc video</h3>
          <p className="mt-1 max-w-xs text-sm text-gray-500">Thêm tệp ảnh hoặc liên kết bên ngoài.</p>
          <Button type="button" size="sm" className="mt-4" onClick={openCreateEditor} disabled={disabled}>Thêm hình ảnh hoặc video</Button>
        </div></div>
      ) : <div className="grid gap-3 md:grid-cols-2">{visibleMedia.map((item) => <MediaItemCard key={item.id} media={item} variantLabel={getVariantLabel(variants, item.variantId)} isMutating={updateMedia.isPending || deleteMedia.isPending} onEdit={() => openEditEditor(item)} onSetPrimary={() => void handleSetPrimary(item)} onDelete={() => void handleDelete(item)} />)}</div>}
    </section>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><label htmlFor={id} className="text-sm font-medium text-gray-700">{label}</label>{children}{error && <p className="text-xs text-danger-600">{error}</p>}</div>;
}

function MediaItemCard({ media, variantLabel, isMutating, onEdit, onSetPrimary, onDelete }: { media: ProductMedia; variantLabel: string | null; isMutating: boolean; onEdit: () => void; onSetPrimary: () => void; onDelete: () => void }) {
  const isImage = media.mediaType === 'IMAGE';
  return (
    <article className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex gap-3">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-100">
          {isImage ? <SafeImage src={media.mediaUrl} alt="Hình ảnh và video sản phẩm" className="h-full w-full object-cover" /> : <ImageOff className="h-5 w-5 text-gray-400" aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {media.primary && <Badge variant="primary">Ảnh chính</Badge>}
            <Badge variant={variantLabel ? 'info' : 'default'}>{variantLabel ? `Biến thể: ${variantLabel}` : 'Thư viện sản phẩm'}</Badge>
            <Badge>{media.mediaType}</Badge>
          </div>
          <p className="mt-2 truncate text-sm font-medium text-gray-900">{(media.storageKey ? 'Tệp đã lưu' : getShortMediaName(media.mediaUrl))}</p>
          {!media.storageKey && <p className="mt-1 flex items-center gap-1 truncate text-xs text-gray-500"><Link className="h-3 w-3 shrink-0" aria-hidden />{media.mediaUrl.split(/[?#]/, 1)[0]}</p>}
          <p className="mt-2 text-xs text-gray-500">Thứ tự <span className="font-medium tabular-nums text-gray-700">{media.sortOrder}</span></p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-3">
        <Button type="button" variant="secondary" size="sm" disabled={isMutating || media.primary || !isImage} onClick={onSetPrimary} leftIcon={<Star className="h-4 w-4" />}>Đặt ảnh chính</Button>
        <Button type="button" variant="secondary" size="sm" disabled={isMutating} onClick={onEdit} leftIcon={<Pencil className="h-4 w-4" />}>Chỉnh sửa</Button>
        <Button type="button" variant="ghost" size="sm" disabled={isMutating} onClick={onDelete} leftIcon={<Trash2 className="h-4 w-4" />}>Gỡ</Button>
      </div>
    </article>
  );
}
