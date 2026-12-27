import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, MoreHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { routes } from '@/constants/routes';
import type { PaymentSummary } from '../types/payment.types';

export function PaymentRowActions({ payment }: { payment: PaymentSummary }) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button ref={anchor} type="button" variant="ghost" size="icon-sm"
        aria-label={`Thao tác thanh toán ${payment.paymentCode}`} aria-haspopup="menu"
        aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </Button>
      <DropdownMenu open={open} anchorRef={anchor} onClose={() => setOpen(false)}>
        <Link to={routes.payments.detail(payment.id)} onClick={() => setOpen(false)}
          className="flex items-center gap-2 rounded px-2 py-2 text-sm hover:bg-gray-50 focus-visible:bg-primary-50">
          <Eye className="size-4" aria-hidden /> Xem thanh toán
        </Link>
      </DropdownMenu>
    </>
  );
}
