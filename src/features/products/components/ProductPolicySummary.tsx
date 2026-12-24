import { RETURN_POLICY_LABELS } from '@/shared/types/returnPolicy';
import type { Product, ProductWriteContract } from '../types/product.types';

import { policySourceLabel } from '../utils/returnPolicySource';

export function ProductPolicySummary({ product }: { product: ProductWriteContract & Partial<Pick<Product, 'categories' | 'returnPolicy'>> }) {
  return (
    <dl className="space-y-2 break-words text-sm">
      <div>
        <dt className="text-muted">Chính sách hiệu lực</dt>
        <dd>{product.effectiveReturnPolicy ? RETURN_POLICY_LABELS[product.effectiveReturnPolicy] : product.returnPolicy ? RETURN_POLICY_LABELS[product.returnPolicy] : 'API Admin chưa cung cấp'}</dd>
      </div>
      <div>
        <dt className="text-muted">Chính sách cấu hình riêng</dt>
        <dd>{product.rawReturnPolicy === undefined ? 'API Admin chưa cung cấp' : product.rawReturnPolicy === null ? 'Không có cấu hình riêng' : RETURN_POLICY_LABELS[product.rawReturnPolicy]}</dd>
      </div>
      <div>
        <dt className="text-muted">Nguồn áp dụng</dt>
        <dd>{product.returnPolicySource ? policySourceLabel(product.returnPolicySource, product.returnPolicyCategoryIds ?? [], product.categories) : 'API chưa cung cấp'}</dd>
      </div>
    </dl>
  );
}
