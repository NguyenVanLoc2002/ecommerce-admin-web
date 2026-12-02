import { CheckCheck, XCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import type { Review } from '../types/review.types';

interface ReviewRowActionsProps {
  review: Review;
  disabled: boolean;
  onApprove: (review: Review) => void;
  onReject: (review: Review) => void;
}

export function ReviewRowActions({ review, disabled, onApprove, onReject }: ReviewRowActionsProps) {
  return (
    <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => onApprove(review)}
        disabled={disabled}
        title="Approve"
        aria-label="Approve review"
        className="size-10 xl:size-8"
      >
        <CheckCheck className="h-4 w-4 text-success-600" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => onReject(review)}
        disabled={disabled}
        title="Reject"
        aria-label="Reject review"
        className="size-10 xl:size-8"
      >
        <XCircle className="h-4 w-4 text-danger-500" />
      </Button>
    </div>
  );
}
