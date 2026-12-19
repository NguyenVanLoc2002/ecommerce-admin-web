import { Paperclip } from 'lucide-react';
import type { Review } from '../types/review.types';

export function ReviewListMedia({ review }: { review: Review }) {
  const count = review.mediaCount ?? 0;
  if (count <= 0 || review.isDeleted) return null;

  // The authorized list response is enough. Do not request binary media per row.
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary-700">
      <Paperclip className="size-3.5" aria-hidden />
      {count.toLocaleString('vi-VN')} tệp
    </span>
  );
}
