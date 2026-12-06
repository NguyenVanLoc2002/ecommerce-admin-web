import { useEffect, useRef, useState } from 'react';
import type { Review } from '../types/review.types';
import { ReviewMediaFile } from './ReviewMediaFile';

export function ReviewListMedia({ review }: { review: Review }) {
  const count = review.mediaCount ?? 0;
  if (count <= 0 || review.isDeleted) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-gray-600">
      {review.mediaPreview?.thumbnailUrl && (
        <ReviewListThumbnail reviewId={review.id} assetId={review.mediaPreview.assetId} />
      )}
      <span>
        {count} {count === 1 ? 'attachment' : 'attachments'}
      </span>
    </div>
  );
}

function ReviewListThumbnail({ reviewId, assetId }: { reviewId: string; assetId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!ref.current || visible) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setVisible(true);
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={ref} className="relative size-11 shrink-0 overflow-hidden rounded-md bg-gray-100">
      {visible && (
        <ReviewMediaFile
          reviewId={reviewId}
          assetId={assetId}
          variant="thumbnail"
          label="review thumbnail"
          compact
        />
      )}
    </div>
  );
}
