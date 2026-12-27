import { useRef, useState } from 'react';
import { Check, Eye, MoreHorizontal, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import type { Review } from '../types/review.types';

interface ReviewRowActionsProps {
  review: Review;
  onOpen: (review: Review) => void;
  onApprove?: (review: Review) => void;
  onReject?: (review: Review) => void;
}

export function ReviewRowActions({ review, onOpen, onApprove, onReject }: ReviewRowActionsProps) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const itemClass = 'flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-gray-50 focus-visible:bg-primary-50';
  const select = (action: (item: Review) => void) => {
    setOpen(false);
    action(review);
  };

  return (
    <>
      <Button ref={anchor} type="button" variant="ghost" size="icon-sm"
        aria-label={`Thao tác đánh giá của ${review.customerName}`} aria-haspopup="menu"
        aria-expanded={open} onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}>
        <MoreHorizontal className="size-4" aria-hidden />
      </Button>
      <DropdownMenu open={open} anchorRef={anchor} onClose={() => setOpen(false)} width={176}>
        <button type="button" className={itemClass} onClick={() => select(onOpen)}>
          <Eye className="size-4" aria-hidden /> Xem chi tiết
        </button>
        {onApprove && (
          <button type="button" className={itemClass} onClick={() => select(onApprove)}>
            <Check className="size-4" aria-hidden /> Duyệt đánh giá
          </button>
        )}
        {onReject && (
          <button type="button" className={`${itemClass} text-danger-700`} onClick={() => select(onReject)}>
            <X className="size-4" aria-hidden /> Từ chối
          </button>
        )}
      </DropdownMenu>
    </>
  );
}
