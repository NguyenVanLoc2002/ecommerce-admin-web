import { useWatch } from 'react-hook-form';
import { SafeImage } from '@/shared/components/ui/SafeImage';
import { Badge } from '@/shared/components/ui/Badge';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import type { ProductFormValues } from '../schemas/productSchema';
import { getProductPreviewMedia } from '../utils/productMedia';
import type { BrandOption, CategoryOption, Product } from '../types/product.types';

interface ProductDraftPreviewProps {
  product: Product;
  brands: BrandOption[];
  categories: CategoryOption[];
}

type ProductDraft = Required<Omit<ProductFormValues, 'brandId' | 'returnPolicy'>> & {
  brandId: string | null;
};

export function ProductDraftPreview({ product, brands, categories }: ProductDraftPreviewProps) {
  const values = useWatch<ProductFormValues>();
  const draft: ProductDraft = {
    name: values.name ?? product.name,
    slug: values.slug ?? product.slug,
    brandId: values.brandId === undefined ? product.brand?.id ?? null : values.brandId,
    categoryIds: values.categoryIds ?? product.categories.map((category) => category.id),
    shortDescription: values.shortDescription ?? product.shortDescription ?? '',
    description: values.description ?? product.description ?? '',
    status: values.status ?? product.status,
    featured: values.featured ?? product.featured,
  };
  const changes = getChanges(product, draft);
  if (values.returnPolicy) changes.push('Chính sách đổi trả');
  const primaryMedia = getProductPreviewMedia(product.media);
  const brandName = brands.find((brand) => brand.id === draft.brandId)?.name ?? 'Chưa gán thương hiệu';
  const categoryNames = categories
    .filter((category) => draft.categoryIds.includes(category.id))
    .map((category) => category.name);

  return (
    <section className="rounded-xl border border-gray-200 bg-surface p-5" aria-label="Xem trước bản nháp">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-gray-900">Xem trước bản nháp</h2>
        </div>
        {changes.length > 0 ? (
          <Badge variant="warning" className="shrink-0 whitespace-nowrap">
            {changes.length} thay đổi
          </Badge>
        ) : (
          <Badge variant="default">Đã lưu</Badge>
        )}
      </div>

      <SafeImage
        src={primaryMedia?.mediaUrl}
        alt={draft.name || 'Ảnh sản phẩm'}
        className="mt-4 aspect-[4/3] w-full overflow-hidden rounded-md bg-gray-100 object-cover"
      />

      <div className="mt-4">
        <p className="truncate text-base font-semibold text-gray-900">{draft.name || 'Sản phẩm chưa có tên'}</p>
        <p className="mt-1 truncate text-sm text-gray-500">{draft.slug || 'Chưa có đường dẫn định danh'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatusBadge type="product" status={draft.status} />
          {draft.featured && <Badge variant="warning">Nổi bật</Badge>}
        </div>
      </div>

      <dl className="mt-5 space-y-3 border-t border-gray-200 pt-4 text-sm">
        <PreviewRow label="Thương hiệu" value={brandName} />
        <PreviewRow
          label="Danh mục"
          value={categoryNames.length > 0 ? categoryNames.join(', ') : 'Chưa gán danh mục'}
        />
        <PreviewRow label="Biến thể" value={`${product.activeVariantCount}/${product.variantCount} đang hoạt động`} />
      </dl>

      {changes.length > 0 && (
        <div className="mt-5 border-t border-gray-200 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Nội dung đã thay đổi</h3>
          <p className="mt-2 text-sm leading-6 text-gray-700">{changes.join(', ')}</p>
        </div>
      )}
    </section>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-gray-500">{label}</dt>
      <dd className="max-w-[11rem] text-right font-medium text-gray-800">{value}</dd>
    </div>
  );
}

function getChanges(product: Product, draft: ProductDraft): string[] {
  const previousCategories = product.categories.map((category) => category.id).sort().join(',');
  const draftCategories = [...draft.categoryIds].sort().join(',');

  return [
    product.name !== draft.name && 'Tên',
    product.slug !== draft.slug && 'Slug',
    (product.brand?.id ?? null) !== draft.brandId && 'Thương hiệu',
    previousCategories !== draftCategories && 'Danh mục',
    (product.shortDescription ?? '') !== draft.shortDescription && 'Mô tả ngắn',
    (product.description ?? '') !== draft.description && 'Mô tả chi tiết',
    product.status !== draft.status && 'Trạng thái',
    product.featured !== draft.featured && 'Nổi bật',
  ].filter((label): label is string => Boolean(label));
}
