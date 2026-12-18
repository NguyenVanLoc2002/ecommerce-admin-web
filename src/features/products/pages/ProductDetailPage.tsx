import { ForbiddenState } from '@/shared/components/feedback/ForbiddenState';
import { useEffect, useState } from 'react';
import { RETURN_POLICY_LABELS } from '@/shared/types/returnPolicy';
import { AlertTriangle, ChevronRight, Film, ImageOff, Layers, Pencil } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { useProduct } from '../hooks/useProduct';
import { useProductInventory } from '../hooks/useProductInventory';
import { ProductInventorySummary } from '../components/ProductInventorySummary';
import type { Product, ProductMedia, ProductVariant } from '../types/product.types';
import { getProductPreviewMedia, sortMedia } from '../utils/productMedia';

function getPriceRange(product: Product): string {
  if (product.minPrice == null && product.maxPrice == null) {
    return 'No price set';
  }

  if (product.minPrice == null || product.minPrice === product.maxPrice) {
    return formatMoney(product.maxPrice ?? product.minPrice ?? 0);
  }

  if (product.maxPrice == null) {
    return formatMoney(product.minPrice);
  }

  return `${formatMoney(product.minPrice)} – ${formatMoney(product.maxPrice)}`;
}

function VariantPrice({ variant }: { variant: ProductVariant }) {
  const price = variant.salePrice ?? variant.basePrice;

  return (
    <div className="text-right">
      <p className="font-medium tabular-nums text-gray-900">{formatMoney(price)}</p>
      {variant.salePrice != null && (
        <p className="mt-0.5 text-xs tabular-nums text-gray-400 line-through">
          {formatMoney(variant.basePrice)}
        </p>
      )}
    </div>
  );
}

function MediaThumbnail({ item }: { item: ProductMedia }) {
  const [hasImageError, setHasImageError] = useState(false);

  if (item.mediaType !== 'IMAGE' || hasImageError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-400">
        {item.mediaType === 'VIDEO' ? (
          <Film className="h-6 w-6" aria-hidden />
        ) : (
          <ImageOff className="h-6 w-6" aria-hidden />
        )}
        <span className="text-xs">{item.mediaType === 'VIDEO' ? 'Video' : 'Không tải được ảnh'}</span>
      </div>
    );
  }

  return (
    <img
      src={item.mediaUrl}
      alt=""
      className="h-full w-full object-cover"
      onError={() => setHasImageError(true)}
    />
  );
}

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const productId = id ?? '';
  const { data: product, isLoading, isError, error, refetch } = useProduct(productId);
  const {
    data: inventory,
    isLoading: isInventoryLoading,
    isError: isInventoryError,
    refetch: refetchInventory,
  } = useProductInventory(productId);
  const isNotFound = isError && error instanceof AppError && error.code === 'PRODUCT_NOT_FOUND';
  const [hasPrimaryImageError, setHasPrimaryImageError] = useState(false);
  const primaryMedia = product ? getProductPreviewMedia(product.media) : undefined;

  useEffect(() => {
    setHasPrimaryImageError(false);
  }, [product?.id, primaryMedia?.mediaUrl]);

  useBreadcrumbLabel(
    productId ? routes.products.detail(productId) : undefined,
    isNotFound ? 'Không tìm thấy' : (product?.name ?? 'Đang tải…'),
  );

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="p-6">
          <SkeletonDetail />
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

  if (isError || !product) {
    return (
      <AdminLayout>
        <div className="p-6">
          <ErrorCard onRetry={() => void refetch()} />
        </div>
      </AdminLayout>
    );
  }

  const media = sortMedia(product.media);
  const variants = product.variants;
  const activeVariantCount =
    product.activeVariantCount ?? variants.filter((variant) => variant.status === 'ACTIVE').length;
  const hasPrimaryMedia = media.some((item) => item.primary);
  const hasAvailablePrimaryPreview = Boolean(primaryMedia?.mediaUrl) && !hasPrimaryImageError;
  const activeVariantIds = new Set(
    variants.filter((variant) => variant.status === 'ACTIVE').map((variant) => variant.id),
  );
  const availableByVariant = new Map<string, number>();
  for (const level of inventory?.items ?? []) {
    availableByVariant.set(
      level.variantId,
      (availableByVariant.get(level.variantId) ?? 0) + level.available,
    );
  }
  const activeVariantsInStock = [...activeVariantIds].filter(
    (variantId) => (availableByVariant.get(variantId) ?? 0) > 0,
  ).length;
  const readinessIssues = [
    {
      label: 'Không có biến thể hoạt động',
      show: activeVariantCount === 0,
      onAction: () => navigate(routes.products.variants(product.id)),
    },
    {
      label: hasPrimaryMedia && !hasAvailablePrimaryPreview
        ? 'Primary preview unavailable'
        : 'No primary media selected',
      show: !hasPrimaryMedia || !hasAvailablePrimaryPreview,
      onAction: () => navigate(routes.products.edit(product.id)),
    },
    {
      label: 'Chưa có khoảng giá',
      show: product.minPrice == null && product.maxPrice == null,
      onAction: () => navigate(routes.products.variants(product.id)),
    },
    {
      label: 'Chưa gán thương hiệu',
      show: !product.brand,
      onAction: () => navigate(routes.products.edit(product.id)),
    },
    {
      label: 'Chưa gán danh mục',
      show: product.categories.length === 0,
      onAction: () => navigate(routes.products.edit(product.id)),
    },
    {
      label: 'Không có biến thể hoạt động còn hàng',
      show: !isInventoryLoading && !isInventoryError && activeVariantCount > 0 && activeVariantsInStock === 0,
      onAction: () =>
        navigate(`${routes.inventory.stock}?stock.productId=${encodeURIComponent(product.id)}`),
    },
  ];
  const activeReadinessIssues = readinessIssues.filter((item) => item.show);

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title={product.name}
          description="Thông tin sản phẩm và khả năng bán."
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Layers className="h-4 w-4" />}
                onClick={() => navigate(routes.products.variants(product.id))}
              >
                Quản lý biến thể
              </Button>
              <Button
                size="sm"
                leftIcon={<Pencil className="h-4 w-4" />}
                onClick={() => navigate(routes.products.edit(product.id))}
              >
                Chỉnh sửa sản phẩm
              </Button>
            </>
          }
        />

        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5">
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="grid items-start gap-4 p-4 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,2fr)] sm:p-5">
                <div className="flex aspect-[4/3] min-w-0 items-center justify-center overflow-hidden rounded-lg bg-gray-50">
                  {primaryMedia?.mediaUrl && !hasPrimaryImageError ? (
                    <img
                      src={primaryMedia.mediaUrl}
                      alt={product.name}
                      className="h-full w-full object-cover"
                      onError={() => setHasPrimaryImageError(true)}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <ImageOff className="h-8 w-8" aria-hidden />
                      <span className="text-sm">Chưa có ảnh đại diện</span>
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="break-all text-sm text-muted">{product.slug}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge type="product" status={product.status} label={{ DRAFT: 'Bản nháp', PUBLISHED: 'Đã xuất bản', ARCHIVED: 'Lưu trữ' }[product.status]} />
                      {product.featured && <Badge variant="warning">Nổi bật</Badge>}
                    </div>
                  </div>

                  {product.shortDescription && (
                    <p className="mt-5 max-w-3xl text-sm leading-6 text-gray-600">
                      {product.shortDescription}
                    </p>
                  )}

                  <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3">
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400">
                        Khoảng giá
                      </dt>
                      <dd className="mt-1 text-lg font-bold tabular-nums text-ink">
                        {getPriceRange(product)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400">
                        Biến thể
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-gray-900">
                        {activeVariantCount}/{product.variantCount} đang hoạt động
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400">
                        Hình ảnh và video
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-gray-900">
                        {media.length} tệp
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-gray-400">
                        Khả năng bán
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-gray-900">
                        {isInventoryLoading
                          ? 'Đang kiểm tra…'
                          : isInventoryError
                            ? 'Chưa có dữ liệu'
                            : `${activeVariantsInStock}/${activeVariantCount} biến thể còn hàng`}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                        Thương hiệu và danh mục
                      </p>
                      <p className="mt-1 text-sm font-medium text-gray-800">
                        {product.brand?.name || 'Chưa gán thương hiệu'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {product.categories.length > 0 ? (
                          product.categories.map((category) => (
                            <Badge key={category.id} variant="default">
                              {category.name}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-sm text-gray-500">Chưa gán danh mục</span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-sm text-gray-500">
                      <span title={product.id}>ID <span className="font-mono">{product.id.slice(-12)}</span></span>
                      <CopyValueButton value={product.id} label="Sao chép ID" />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {activeReadinessIssues.length > 0 && (
              <section
                className="rounded-xl border border-warning-200 bg-warning-50 p-4"
                aria-labelledby="catalog-readiness-heading"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-700" aria-hidden />
                    <div>
                      <h2 id="catalog-readiness-heading" className="text-sm font-semibold text-gray-900">
                        Cần xử lý
                      </h2>
                      <p className="mt-1 text-sm text-gray-600">
                        Kiểm tra các mục sau trước khi bán sản phẩm.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeReadinessIssues.map((item) => (
                      <Button
                        key={item.label}
                        variant="secondary"
                        size="sm"
                        onClick={item.onAction}
                        rightIcon={<ChevronRight className="h-4 w-4" aria-hidden />}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            <ProductInventorySummary
              variants={variants}
              inventory={inventory}
              isLoading={isInventoryLoading}
              isError={isInventoryError}
              onRetry={() => void refetchInventory()}
              onViewInventory={() =>
                navigate(`${routes.inventory.stock}?stock.productId=${encodeURIComponent(product.id)}`)
              }
            />

              <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 px-6 py-4">
                    <div>
                      <h2 className="text-sm font-semibold text-gray-900">Biến thể</h2>
                      <p className="mt-1 text-sm text-gray-500">
                        {variants.length > 5
                          ? `Hiển thị 5 trong số ${product.variantCount} biến thể và giá hiện hành.`
                          : 'Biến thể và giá hiện hành.'}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(routes.products.variants(product.id))}
                    >
                      Xem tất cả
                    </Button>
                  </div>
                  {variants.length === 0 ? (
                    <div className="px-6 py-10 text-center">
                      <Layers className="mx-auto h-7 w-7 text-gray-300" aria-hidden />
                      <p className="mt-3 text-sm font-medium text-gray-700">Chưa có biến thể</p>
                      <p className="mt-1 text-sm text-gray-500">
                        Thêm biến thể để khách có thể mua sản phẩm.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {variants.slice(0, 5).map((variant) => (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => navigate(routes.products.variants(product.id))}
                          className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
                          aria-label={`Quản lý biến thể ${variant.variantName}`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-medium text-gray-900">
                                {variant.variantName}
                              </p>
                              <StatusBadge type="variant" status={variant.status} label={variant.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'} />
                            </div>
                            <p className="mt-1 truncate font-mono text-xs text-gray-400">
                              {variant.sku}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <VariantPrice variant={variant} />
                            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
              </section>

              <section className="rounded-xl border border-gray-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-gray-900">Mô tả</h2>
                <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-gray-600">
                  {product.description || 'Chưa có mô tả chi tiết.'}
                </p>
              </section>

          </div>
          <aside className="min-w-0 space-y-5">
            <section className="space-y-3 rounded-lg border border-line bg-surface p-5">
              <h2 className="text-sm font-semibold text-ink">Chính sách đổi trả</h2>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-muted">Chính sách hiệu lực</dt>
                  <dd>{product.returnPolicy ? RETURN_POLICY_LABELS[product.returnPolicy] : 'API Admin chưa cung cấp'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Chính sách cấu hình riêng</dt>
                  <dd>API Admin chưa cung cấp</dd>
                  <dt className="mt-2 text-muted">Nguồn áp dụng</dt>
                  <dd>API chưa cung cấp</dd>
                </div>
              </dl>
            </section>
            <section className="rounded-xl border border-gray-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-gray-900">Hình ảnh và video</h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Hiển thị {Math.min(media.length, 12)}/{media.length} tệp.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(routes.products.edit(product.id))}
                  >
                    Quản lý hình ảnh và video
                  </Button>
                </div>
                {media.length === 0 ? (
                  <p className="mt-5 text-sm text-gray-500">Chưa có hình ảnh hoặc video.</p>
                ) : (
                  <>
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {media.slice(0, 12).map((item) => (
                      <a
                        key={item.id}
                        href={item.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={item.mediaType === 'VIDEO' ? 'Mở video trong tab mới' : 'Mở ảnh trong tab mới'}
                        className="relative aspect-square overflow-hidden rounded-lg bg-gray-100"
                      >
                        <MediaThumbnail item={item} />
                        {item.primary && (
                          <Badge className="absolute left-2 top-2" variant="primary">
                            Ảnh chính
                          </Badge>
                        )}
                      </a>
                    ))}
                  </div>
                  {media.length > 12 && (
                    <div className="mt-4 flex justify-end">
                      <Button variant="link" size="sm" onClick={() => navigate(routes.products.edit(product.id))}>
                        View all media ({media.length})
                      </Button>
                    </div>
                  )}
                  </>
                )}
            </section>
            <dl className="grid gap-2 rounded-lg border border-line bg-surface p-5 text-sm text-muted">
              <div className="flex gap-1">
                <dt>Ngày tạo</dt>
                <dd className="text-gray-700">{formatDateTime(product.createdAt)}</dd>
              </div>
              <div className="flex gap-1">
                <dt>Cập nhật lần cuối</dt>
                <dd className="text-gray-700">{formatDateTime(product.updatedAt)}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
}
