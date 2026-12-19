import { useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';

export function LoyaltyRowMenu({ label, edit, publication, published }: {
  label: string; edit: () => void; publication: () => void; published: boolean;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const select = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  const itemClass = "w-full rounded px-2 py-2 text-left text-sm hover:bg-gray-50 focus-visible:bg-primary-50";
  return <>
    <Button ref={anchor} variant="ghost" size="icon-sm" aria-label={`Thao tác · ${label}`}
      aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <MoreHorizontal className="size-4" aria-hidden />
    </Button>
    <DropdownMenu open={open} anchorRef={anchor} onClose={() => setOpen(false)}>
      <button type="button" className={itemClass} onClick={select(edit)}>Chỉnh sửa</button>
      <button type="button" className={itemClass} onClick={select(publication)}>{published ? 'Ngừng công bố' : 'Công bố'}</button>
    </DropdownMenu>
  </>;
}
