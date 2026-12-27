import { Badge } from '@/shared/components/ui/Badge';
import { paymentStatus } from '../utils/paymentPresentation';

export function PaymentStatusPill({ status }: { status: string }) {
  const { label, tone } = paymentStatus(status);
  return <Badge variant={tone} dot className="whitespace-nowrap">{label}</Badge>;
}
