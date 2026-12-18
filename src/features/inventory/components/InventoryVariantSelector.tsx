import { useEffect, useMemo, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Search } from 'lucide-react';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { SoftDeleteState } from '@/shared/types/api.types';
import { cn } from '@/shared/utils/cn';
import { Input } from '@/shared/components/ui/Input';
import { Select, type SelectOption } from '@/shared/components/ui/Select';
import { Spinner } from '@/shared/components/ui/Spinner';
import { useVariants } from '@/features/products/hooks/useVariants';
import type { ProductListItem, ProductVariant } from '@/features/products/types/product.types';
import { useInventoryProductOptions } from '../hooks/useInventoryProductOptions';

interface InventoryVariantSelectorProps {
  open: boolean;
  disabled?: boolean;
  onProductChange?: (productName?: string) => void;
}

interface InventoryVariantFormValues {
  variantId: string;
}

interface SelectedProductState {
  id: string;
  name: string;
  label: string;
}

export function InventoryVariantSelector({
  open,
  disabled,
  onProductChange,
}: InventoryVariantSelectorProps) {
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<InventoryVariantFormValues>();

  const [productSearch, setProductSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<SelectedProductState | null>(null);
  const debouncedProductSearch = useDebounce(productSearch, 300);

  useEffect(() => {
    if (!open) {
      return;
    }

    setProductSearch('');
    setSelectedProduct(null);
  }, [open]);

  const {
    data: productData,
    isLoading: productsLoading,
    isError: productsError,
  } = useInventoryProductOptions(debouncedProductSearch, open);

  const {
    data: variants,
    isLoading: variantsLoading,
    isError: variantsError,
  } = useVariants(selectedProduct?.id, { deletedState: SoftDeleteState.ACTIVE });

  const fetchedProductOptions = useMemo(
    () => (productData?.items ?? []).map((product) => toProductOption(product)),
    [productData],
  );

  const productOptions = useMemo<SelectOption[]>(() => {
    if (!selectedProduct) {
      return fetchedProductOptions;
    }

    return fetchedProductOptions.some((option) => option.value === selectedProduct.id)
      ? fetchedProductOptions
      : [{ value: selectedProduct.id, label: selectedProduct.label }, ...fetchedProductOptions];
  }, [fetchedProductOptions, selectedProduct]);

  const variantOptions = useMemo(
    () => (variants ?? []).map((variant) => toVariantOption(variant, selectedProduct?.name)),
    [selectedProduct?.name, variants],
  );

  const variantError = typeof errors.variantId?.message === 'string'
    ? errors.variantId.message
    : undefined;

  const productHelpText = productsError
    ? 'Không thể tải sản phẩm. Hãy thử từ khóa khác.'
    : debouncedProductSearch && !productsLoading && fetchedProductOptions.length === 0
      ? 'Không có sản phẩm khớp từ khóa.'
      : 'Tìm sản phẩm rồi chọn biến thể.';

  const variantHelpText = !selectedProduct
    ? 'Chọn sản phẩm trước khi chọn biến thể.'
    : variantsError
      ? 'Không thể tải biến thể của sản phẩm đã chọn.'
      : variantsLoading
        ? 'Đang tải biến thể…'
        : variantOptions.length === 0
          ? 'Sản phẩm này chưa có biến thể.'
          : '';

  const variantPlaceholder = !selectedProduct
    ? 'Chọn sản phẩm trước'
    : variantsLoading
      ? 'Đang tải biến thể…'
      : variantsError
        ? 'Không thể tải biến thể'
        : variantOptions.length === 0
          ? 'Không có biến thể'
          : 'Chọn biến thể…';

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="inventory-product-search" className="text-sm font-medium text-gray-700">
          Tìm sản phẩm
        </label>
        <Input
          id="inventory-product-search"
          value={productSearch}
          onChange={(event) => setProductSearch(event.target.value)}
          placeholder="Tìm theo tên sản phẩm…"
          disabled={disabled}
          leftIcon={<Search className="h-4 w-4" />}
          rightIcon={productsLoading ? <Spinner size="sm" label="Đang tải sản phẩm…" /> : undefined}
        />
        <p className={cn('text-xs', productsError ? 'text-danger-600' : 'text-gray-500')}>
          {productHelpText}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="inventory-product-select" className="text-sm font-medium text-gray-700">
            Sản phẩm
          </label>
          <Select
            id="inventory-product-select"
            value={selectedProduct?.id ?? ''}
            disabled={disabled}
            onChange={(event) => {
              const nextProductId = event.target.value;
              const nextProduct = productData?.items.find((product) => String(product.id) === nextProductId);

              setSelectedProduct(
                nextProduct
                  ? {
                      id: String(nextProduct.id),
                      name: nextProduct.name,
                      label: formatProductLabel(nextProduct),
                    }
                  : null,
              );
              onProductChange?.(nextProduct?.name);
              setValue('variantId', '', { shouldDirty: true, shouldValidate: true });
            }}
            options={[
              { value: '', label: 'Chọn sản phẩm…' },
              ...productOptions,
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="variantId" className="text-sm font-medium text-gray-700">
            Biến thể / SKU
            <span className="ml-0.5 text-danger-500">*</span>
          </label>
          <Controller
            control={control}
            name="variantId"
            render={({ field }) => (
              <Select
                id="variantId"
                {...field}
                value={field.value ?? ''}
                disabled={
                  disabled
                  || !selectedProduct
                  || variantsLoading
                  || variantsError
                  || variantOptions.length === 0
                }
                error={!!variantError}
                options={[
                  { value: '', label: variantPlaceholder },
                  ...variantOptions,
                ]}
              />
            )}
          />
          {variantError ? (
            <p className="text-xs text-danger-600">{variantError}</p>
          ) : (
            <p className={cn('text-xs', variantsError ? 'text-danger-600' : 'text-gray-500')}>
              {variantHelpText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function toProductOption(product: ProductListItem): SelectOption {
  return {
    value: String(product.id),
    label: formatProductLabel(product),
  };
}

function formatProductLabel(product: ProductListItem): string {
  return `${product.name} (${product.activeVariantCount} biến thể hoạt động)`;
}

function toVariantOption(variant: ProductVariant, productName?: string): SelectOption {
  const primaryLabel = variant.variantName || variant.sku || String(variant.id);
  const skuLabel = variant.sku ? ` (${variant.sku})` : '';
  const productLabel = productName ? ` - ${productName}` : '';

  return {
    value: String(variant.id),
    label: `${primaryLabel}${skuLabel}${productLabel}`,
  };
}
