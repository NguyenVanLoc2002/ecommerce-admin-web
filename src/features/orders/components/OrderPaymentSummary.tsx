import { CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { PaymentMethod, OrderPaymentStatus } from '@/shared/types/enums';
import { routes } from '@/constants/routes';
import { OrderStageBadge } from './OrderStageBadge';
import { orderPaymentMethod } from '../utils/orderPresentation';

export function OrderPaymentSummary({ paymentMethod, paymentStatus, totalAmount, orderCode, canReadPayments = false }: {
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus | null;
  totalAmount: number;
  orderCode: string;
  canReadPayments?: boolean;
}) {
  return <section aria-labelledby="order-pay-summary" className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4">
    <h2 id="order-pay-summary" className="flex items-center gap-2 text-base font-bold text-gray-900">
      <CreditCard className="size-4" aria-hidden /> Thanh toán
    </h2>
    <dl className="space-y-2 text-sm">
      <div className="flex items-baseline justify-between gap-3"><dt className="text-gray-600">Phương thức</dt><dd>{orderPaymentMethod(paymentMethod)}</dd></div>
      <div className="flex items-baseline justify-between gap-3"><dt className="text-gray-600">Trạng thái</dt><dd><OrderStageBadge kind="payment" status={paymentStatus} paymentMethod={paymentMethod} /></dd></div>
      <div className="flex items-baseline justify-between gap-3"><dt className="text-gray-600">Tổng theo đơn</dt><dd className="font-semibold tabular-nums">{formatMoney(totalAmount)}</dd></div>
    </dl>
    {canReadPayments && <Link className="inline-block text-sm font-medium text-primary-700 hover:underline"
      to={`${routes.payments.list}?orderCode=${encodeURIComponent(orderCode)}`}>Xem giao dịch thanh toán</Link>}
  </section>;
}
