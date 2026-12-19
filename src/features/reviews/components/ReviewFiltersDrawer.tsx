import { useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import type { ReviewListParams } from '../types/review.types';

const STARS = [
  { value: '', label: 'Không giới hạn' },
  ...[1, 2, 3, 4, 5].map((rating) => ({ value: String(rating), label: `${rating} sao` })),
];
const UUID_PATTERN = '[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}';

export function ReviewFiltersDrawer({
  filters, onApply, onClose,
}: {
  filters: ReviewListParams;
  onApply: (updates: Partial<ReviewListParams>) => void;
  onClose: () => void;
}) {
  const [productId, setProductId] = useState(filters.productId ?? '');
  const [customerId, setCustomerId] = useState(filters.customerId ?? '');
  const [minRating, setMinRating] = useState(filters.minRating ? String(filters.minRating) : '');
  const [maxRating, setMaxRating] = useState(filters.maxRating ? String(filters.maxRating) : '');
  const invalidRange = Boolean(minRating && maxRating && Number(minRating) > Number(maxRating));

  return (
    <Drawer open onClose={onClose} title="Bộ lọc đánh giá"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => onApply({
            productId: undefined, customerId: undefined, minRating: undefined, maxRating: undefined, page: 0,
          })}>Xóa bộ lọc</Button>
          <Button type="submit" form="review-filters" disabled={invalidRange}>Áp dụng</Button>
        </>
      }>
      <form id="review-filters" className="min-w-0 space-y-4" onSubmit={(event) => {
        event.preventDefault();
        if (invalidRange) return;
        onApply({
          productId: productId.trim() || undefined,
          customerId: customerId.trim() || undefined,
          minRating: minRating ? Number(minRating) : undefined,
          maxRating: maxRating ? Number(maxRating) : undefined,
          page: 0,
        });
      }}>
        <div className="grid grid-cols-2 gap-3">
          <label className="min-w-0 space-y-1.5 text-sm">
            <span>Điểm từ</span>
            <Select options={STARS} value={minRating}
              onChange={(event) => setMinRating(event.target.value)}
              error={invalidRange} aria-describedby={invalidRange ? 'review-rating-error' : undefined} />
          </label>
          <label className="min-w-0 space-y-1.5 text-sm">
            <span>Điểm đến</span>
            <Select options={STARS} value={maxRating}
              onChange={(event) => setMaxRating(event.target.value)}
              error={invalidRange} aria-describedby={invalidRange ? 'review-rating-error' : undefined} />
          </label>
        </div>
        {invalidRange && <p id="review-rating-error" role="alert" className="text-sm text-danger-700">Điểm tối đa không được nhỏ hơn điểm tối thiểu.</p>}
        <label className="block space-y-1.5 text-sm">
          <span>ID sản phẩm</span>
          <Input value={productId} pattern={UUID_PATTERN} onChange={(event) => setProductId(event.target.value)} />
        </label>
        <label className="block space-y-1.5 text-sm">
          <span>ID khách hàng</span>
          <Input value={customerId} pattern={UUID_PATTERN} onChange={(event) => setCustomerId(event.target.value)} />
        </label>
      </form>
    </Drawer>
  );
}
