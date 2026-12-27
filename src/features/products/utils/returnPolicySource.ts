import type { ReturnPolicySource, ProductCategory } from '../types/product.types';

const SOURCE_LABELS: Record<ReturnPolicySource, string> = {
  PRODUCT: 'Sản phẩm',
  CATEGORY: 'Danh mục',
  BOTH: 'Sản phẩm và danh mục',
  DEFAULT: 'Mặc định',
};

export function policySourceLabel(source: ReturnPolicySource, ids: string[], categories: ProductCategory[] = []) {
  const names = new Map(categories.map(({ id, name }) => [id, name]));
  return ids.length ? `${SOURCE_LABELS[source]} · ${ids.map((id) => names.get(id) ?? id).join(', ')}` : SOURCE_LABELS[source];
}

