import { useEffect, useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { SoftDeleteFilter } from '@/shared/components/ui/SoftDeleteFilter';
import type { ProductListParams } from '../types/product.types';
import type { MultiSelectOption } from '@/shared/components/ui/MultiSelectDropdown';
import { SoftDeleteState } from '@/shared/types/api.types';

const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'PUBLISHED', label: 'Đã xuất bản' },
  { value: 'ARCHIVED', label: 'Lưu trữ' },
];

const FEATURED_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'true', label: 'Chỉ sản phẩm nổi bật' },
  { value: 'false', label: 'Không nổi bật' },
];

interface ProductFiltersDrawerProps {
  open: boolean;
  onClose: () => void;
  filters: ProductListParams;
  categoryOptions: MultiSelectOption[];
  brandOptions: MultiSelectOption[];
  onApply: (updates: Partial<ProductListParams>) => void;
  onReset: () => void;
}

export function ProductFiltersDrawer({
  open,
  onClose,
  filters,
  categoryOptions,
  brandOptions,
  onApply,
  onReset,
}: ProductFiltersDrawerProps) {
  const [localStatus, setLocalStatus] = useState<ProductListParams['status'] | ''>(
    filters.status ?? '',
  );
  const [localCategoryId, setLocalCategoryId] = useState<string>(
    filters.categoryId ? String(filters.categoryId) : '',
  );
  const [localBrandId, setLocalBrandId] = useState<string>(
    filters.brandId ? String(filters.brandId) : '',
  );
  const [localFeatured, setLocalFeatured] = useState<string>(
    typeof filters.featured === 'boolean' ? String(filters.featured) : '',
  );
  const [localMinPrice, setLocalMinPrice] = useState<string>(
    filters.minPrice != null ? String(filters.minPrice) : '',
  );
  const [localMaxPrice, setLocalMaxPrice] = useState<string>(
    filters.maxPrice != null ? String(filters.maxPrice) : '',
  );
  const [localDeletedState, setLocalDeletedState] = useState(
    filters.deletedState ?? SoftDeleteState.ACTIVE,
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    setLocalStatus(filters.status ?? '');
    setLocalCategoryId(filters.categoryId ? String(filters.categoryId) : '');
    setLocalBrandId(filters.brandId ? String(filters.brandId) : '');
    setLocalFeatured(typeof filters.featured === 'boolean' ? String(filters.featured) : '');
    setLocalMinPrice(filters.minPrice != null ? String(filters.minPrice) : '');
    setLocalMaxPrice(filters.maxPrice != null ? String(filters.maxPrice) : '');
    setLocalDeletedState(filters.deletedState ?? SoftDeleteState.ACTIVE);
  }, [filters, open]);

  const handleApply = () => {
    onApply({
      status: localStatus || undefined,
      categoryId: localCategoryId || undefined,
      brandId: localBrandId || undefined,
      featured: parseOptionalBoolean(localFeatured),
      minPrice: parseOptionalNumber(localMinPrice),
      maxPrice: parseOptionalNumber(localMaxPrice),
      deletedState: localDeletedState,
      page: 0,
    });
    onClose();
  };

  const handleReset = () => {
    setLocalStatus('');
    setLocalCategoryId('');
    setLocalBrandId('');
    setLocalFeatured('');
    setLocalMinPrice('');
    setLocalMaxPrice('');
    setLocalDeletedState(SoftDeleteState.ACTIVE);
    onReset();
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Lọc sản phẩm"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={handleReset}>
            Đặt lại
          </Button>
          <Button onClick={handleApply}>Áp dụng</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="product-filter-status" className="text-sm font-medium text-gray-700">Trạng thái</label>
          <Select id="product-filter-status"
            options={STATUS_OPTIONS}
            value={localStatus}
            onChange={(event) => setLocalStatus(event.target.value as ProductListParams['status'] | '')}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="product-filter-category" className="text-sm font-medium text-gray-700">Danh mục</label>
          <Select id="product-filter-category"
            options={[
              { value: '', label: 'Tất cả danh mục' },
              ...categoryOptions.map((category) => ({
                value: String(category.value),
                label: category.label,
              })),
            ]}
            value={localCategoryId}
            onChange={(event) => setLocalCategoryId(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="product-filter-brand" className="text-sm font-medium text-gray-700">Thương hiệu</label>
          <Select id="product-filter-brand"
            options={[
              { value: '', label: 'Tất cả thương hiệu' },
              ...brandOptions.map((brand) => ({
                value: String(brand.value),
                label: brand.label,
              })),
            ]}
            value={localBrandId}
            onChange={(event) => setLocalBrandId(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="product-filter-featured" className="text-sm font-medium text-gray-700">Nổi bật</label>
          <Select id="product-filter-featured"
            options={FEATURED_OPTIONS}
            value={localFeatured}
            onChange={(event) => setLocalFeatured(event.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="product-filter-min-price" className="text-sm font-medium text-gray-700">Giá tối thiểu</label>
            <Input id="product-filter-min-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={localMinPrice}
              onChange={(event) => setLocalMinPrice(event.target.value)}
              placeholder="0 ₫"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="product-filter-max-price" className="text-sm font-medium text-gray-700">Giá tối đa</label>
            <Input id="product-filter-max-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={localMaxPrice}
              onChange={(event) => setLocalMaxPrice(event.target.value)}
              placeholder="0 ₫"
            />
          </div>
        </div>

        <div className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-500">
          Một biến thể phải đáp ứng đồng thời cả hai giới hạn giá.
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-700">Bản ghi</label>
          <SoftDeleteFilter value={localDeletedState} onChange={setLocalDeletedState} />
        </div>
      </div>
    </Drawer>
  );
}

function parseOptionalNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseOptionalBoolean(value: string): boolean | undefined {
  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  return undefined;
}
