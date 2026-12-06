import { Star } from 'lucide-react';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { formatDateTime } from '@/shared/utils/formatDate';
import type { Review } from '../types/review.types';
import { ReviewGallery } from './ReviewGallery';

export function ReviewDetail({ review }: { review: Review }) {
  const variantLabel = [review.variantName, review.sku ? `SKU ${review.sku}` : null]
    .filter(Boolean)
    .join(' - ');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge type="review" status={review.status} />
        <StatusBadge type="soft-delete" status={review.isDeleted ?? false} />
      </div>

      <div>
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-500">Rating</p>
        <div className="flex items-center gap-0.5">
          {Array.from({ length: 5 }, (_, index) => (
            <Star
              key={index}
              aria-hidden
              className={`size-4 ${index < review.rating ? 'fill-warning-400 text-warning-400' : 'fill-gray-200 text-gray-200'}`}
            />
          ))}
          <span className="ml-1.5 text-sm font-medium text-gray-700">{review.rating}/5</span>
        </div>
      </div>

      <div>
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-500">Comment</p>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800">
          {review.comment?.trim() ? review.comment : 'No comment provided.'}
        </p>
      </div>

      {!review.isDeleted && review.media && review.media.length > 0 && (
        <ReviewGallery reviewId={review.id} media={review.media} />
      )}

      <dl className="grid grid-cols-2 gap-4 text-sm text-gray-700">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wider text-gray-500">Variant</dt>
          <dd>{variantLabel || 'Variant not specified'}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wider text-gray-500">Customer</dt>
          <dd>{review.customerName}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wider text-gray-500">Created</dt>
          <dd>{formatDateTime(review.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wider text-gray-500">Updated</dt>
          <dd>{review.updatedAt ? formatDateTime(review.updatedAt) : 'Not available'}</dd>
        </div>
      </dl>

      <div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Moderation</p>
        <dl className="grid grid-cols-2 gap-3 text-sm text-gray-700">
          <div>
            <dt className="text-xs text-gray-500">By</dt>
            <dd>{review.moderatedBy ?? 'Not available'}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">At</dt>
            <dd>{review.moderatedAt ? formatDateTime(review.moderatedAt) : 'Not available'}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-gray-500">Admin note</dt>
            <dd className="whitespace-pre-wrap">{review.adminNote || 'No admin note.'}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
