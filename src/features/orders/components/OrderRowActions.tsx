import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Eye, MoreHorizontal, Pencil, Truck, XCircle } from 'lucide-react';
import { routes } from '@/constants/routes';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { toast } from '@/shared/stores/uiStore';
import type { OrderSummary } from '../types/order.types';
import { canRequestOrderCancellation, nextOrderAction, type OrderActionMode } from '../utils/orderActions';

const itemClass = 'flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-gray-50 focus-visible:bg-primary-50';

export function OrderRowActions({ order, canWrite, canCancel, canCreateShipment, onOpen }: {
  order: OrderSummary;
  canWrite: boolean;
  canCancel: boolean;
  canCreateShipment: boolean;
  onOpen?: (order: OrderSummary, mode: OrderActionMode) => void;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function openAction(mode: OrderActionMode) {
    setOpen(false);
    onOpen?.(order, mode);
  }

  async function copyOrderCode() {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(order.orderCode);
      toast.success('Đã sao chép mã đơn.');
    } catch {
      toast.error('Không thể sao chép tự động. Hãy chọn và sao chép mã đơn.');
    }
  }

  return <>
    <Button ref={anchor} type="button" variant="ghost" size="icon-sm" className="size-10"
      aria-label={`Thao tác đơn ${order.orderCode}`} aria-haspopup="menu"
      aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <MoreHorizontal className="size-5" aria-hidden />
    </Button>
    <DropdownMenu open={open} anchorRef={anchor} onClose={() => setOpen(false)} width={220}>
      <Link to={routes.orders.detail(order.id)} onClick={() => setOpen(false)} className={itemClass}>
        <Eye className="size-4" aria-hidden /> Xem chi tiết
      </Link>
      {onOpen && canWrite && nextOrderAction(order) && <button type="button" className={itemClass} onClick={() => openAction('status')}>
        <Pencil className="size-4" aria-hidden /> Cập nhật trạng thái
      </button>}
      {canCreateShipment && order.shipmentCreationEligible === true &&
        <Link to={routes.shipments.createForOrder(order.id)} onClick={() => setOpen(false)} className={itemClass}>
          <Truck className="size-4" aria-hidden /> Tạo vận đơn
        </Link>}
      <button type="button" className={itemClass} onClick={() => void copyOrderCode()}>
        <Copy className="size-4" aria-hidden /> Sao chép mã đơn
      </button>
      {onOpen && canCancel && canRequestOrderCancellation(order.status) &&
        <button type="button" className={`${itemClass} text-danger-700`} onClick={() => openAction('cancellation')}>
          <XCircle className="size-4" aria-hidden /> Xử lý hủy đơn
        </button>}
    </DropdownMenu>
  </>;
}
