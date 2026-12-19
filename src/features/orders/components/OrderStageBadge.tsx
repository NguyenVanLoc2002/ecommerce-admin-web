import { Badge } from '@/shared/components/ui/Badge';
import type { PaymentMethod } from '@/shared/types/enums';
import { orderStage } from '../utils/orderPresentation';

export function OrderStageBadge({ kind, status, paymentMethod, compact = false }: {
  kind: 'order' | 'payment' | 'shipment';
  status: string | null | undefined;
  paymentMethod?: PaymentMethod | null;
  compact?: boolean;
}) {
  if (!status) return <span aria-label="Chưa có dữ liệu" className="text-sm text-gray-500">—</span>;
  const { label, variant } = orderStage(kind, status, paymentMethod);
  return <Badge variant={variant} className={compact ? 'whitespace-nowrap px-1.5' : 'max-w-full whitespace-normal'}><span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />{label}</Badge>;
}
