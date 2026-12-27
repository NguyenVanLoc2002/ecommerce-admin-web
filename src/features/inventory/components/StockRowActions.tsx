import { useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';

interface StockRowActionsProps {
  sku: string;
  onImport?: () => void;
  onAdjust?: () => void;
  onHistory: () => void;
}

export function StockRowActions({ sku, onImport, onAdjust, onHistory }: StockRowActionsProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const select = (action: () => void) => {
    setOpen(false);
    action();
  };
  const itemClass = 'block w-full px-3 py-2 text-left text-sm hover:bg-primary-50';

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="icon-sm"
        aria-label={`Thao tác tồn kho ${sku}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </Button>
      <DropdownMenu open={open} anchorRef={trigger} onClose={() => setOpen(false)}>
        {onImport && <button type="button" className={itemClass} onClick={() => select(onImport)}>Nhập kho</button>}
        {onAdjust && <button type="button" className={itemClass} onClick={() => select(onAdjust)}>Điều chỉnh</button>}
        <button type="button" className={itemClass} onClick={() => select(onHistory)}>Lịch sử biến động</button>
      </DropdownMenu>
    </>
  );
}
