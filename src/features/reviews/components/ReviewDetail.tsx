import type { ReactNode } from 'react';
import { Star } from 'lucide-react';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { formatDateTime } from '@/shared/utils/formatDate';
import type { Review } from '../types/review.types';
import { ReviewGallery } from './ReviewGallery';
import { ReviewStatusBadge } from './ReviewStatusBadge';

function ReviewField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-baseline gap-2">
      <dt className="text-xs text-gray-600">{label}</dt>
      <dd className="min-w-0 text-sm font-medium text-gray-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export function ReviewDetail({ review }: { review: Review }) {
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ReviewStatusBadge status={review.status} />
        {review.isDeleted && <StatusBadge type="soft-delete" status={true} />}
      </div>

      <dl className="space-y-2 text-sm">
        <ReviewField label="Biến thể">{review.variantName || '—'}</ReviewField>
        <ReviewField label="SKU">{review.sku || '—'}</ReviewField>
        <ReviewField label="Khách hàng">{review.customerName}</ReviewField>
        <ReviewField label="Điểm">
          <span className="inline-flex flex-wrap items-center gap-0.5">
            {Array.from({ length: 5 }, (_, index) => (
              <Star key={index} aria-hidden className={`size-4 ${index < review.rating
                ? 'fill-warning-400 text-warning-500' : 'fill-gray-200 text-gray-200'}`} />
            ))}
            <span className="ml-1.5 tabular-nums">{review.rating}/5</span>
          </span>
        </ReviewField>
        <ReviewField label="Ngày gửi">{formatDateTime(review.createdAt)}</ReviewField>
        <ReviewField label="Cập nhật">{formatDateTime(review.updatedAt)}</ReviewField>
        <ReviewField label="Người duyệt">{review.moderatedBy ?? '—'}</ReviewField>
        <ReviewField label="Lúc duyệt">{formatDateTime(review.moderatedAt)}</ReviewField>
        <ReviewField label="Ghi chú nội bộ"><span className="whitespace-pre-wrap">{review.adminNote || '—'}</span></ReviewField>
      </dl>

      <section className="space-y-1 rounded-lg border border-line p-3" aria-label="Nội dung khách gửi">
        <h4 className="text-sm font-semibold text-gray-900">Nội dung khách gửi</h4>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800">
          {review.comment?.trim() ? review.comment : 'Không có nội dung.'}
        </p>
      </section>

      {!review.isDeleted && (review.media?.length ? (
        <ReviewGallery reviewId={review.id} media={review.media} />
      ) : (
        <p className="text-sm text-gray-600">
          {review.mediaCount ? 'Không có thông tin tệp đính kèm.' : 'Không có tệp đính kèm.'}
        </p>
      ))}
    </div>
  );
}
