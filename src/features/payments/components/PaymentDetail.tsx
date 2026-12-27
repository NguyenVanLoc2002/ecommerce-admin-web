import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDateTime } from '@/shared/utils/formatDate';
import { routes } from '@/constants/routes';
import { PaymentStatusPill } from './PaymentStatusPill';
import { TransactionHistoryTable } from './TransactionHistoryTable';
import { canCollectCod, paymentMethodLabel } from '../utils/paymentPresentation';
import type { Payment, PaymentTransaction } from '../types/payment.types';

interface PaymentDetailProps {
  payment: Payment;
  transactions: PaymentTransaction[] | undefined;
  transactionsLoading: boolean;
  transactionsError: boolean;
  onRetryTransactions: () => void;
  canCollect: boolean;
  canLinkOrder: boolean;
  isMarkingPaid: boolean;
  onMarkPaid: () => void;
  audit?: React.ReactNode;
  notice?: React.ReactNode;
}

export function PaymentDetail({
  payment, transactions, transactionsLoading, transactionsError, onRetryTransactions,
  canCollect, canLinkOrder, isMarkingPaid, onMarkPaid, audit, notice,
}: PaymentDetailProps) {
  const due = canCollectCod(payment);
  const captured = payment.paidAt && ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment.status);
  return (
    <div className="min-w-0 space-y-4" data-frame="IND-EX-PAY-004">
      <section className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface px-4 py-3" aria-label="Tổng quan thanh toán">
        <dl className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
          <div><dt className="text-xs text-gray-600">Số tiền giao dịch</dt><dd className="text-xl font-semibold tabular-nums">{formatMoney(payment.amount)}</dd></div>
          <div><dt className="text-xs text-gray-600">Trạng thái</dt><dd><PaymentStatusPill status={payment.status} /></dd></div>
          <div><dt className="text-xs text-gray-600">Phương thức</dt><dd className="text-sm font-medium">{paymentMethodLabel(payment.method)}</dd></div>
        </dl>
        {canCollect && due && <Button type="button" isLoading={isMarkingPaid} leftIcon={<CheckCircle className="size-4" aria-hidden />} onClick={onMarkPaid}>Ghi nhận đã thu</Button>}
      </section>

      {notice}
      {due && <p className="rounded-md bg-primary-50 px-4 py-2 text-sm text-primary-800">COD còn phải thu · {formatMoney(payment.amount)}</p>}
      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <section className="min-w-0 space-y-2.5 rounded-lg border border-line bg-surface p-4" aria-label="Tóm tắt thanh toán">
            <h2 className="font-semibold text-gray-900">Tóm tắt thanh toán</h2>
            <dl className="grid min-w-0 gap-x-6 gap-y-2 sm:grid-cols-2">
              <div><dt className="text-xs text-gray-600">Mốc tạo khoản thanh toán</dt><dd className="text-sm">{formatDateTime(payment.createdAt)}</dd></div>
              <div><dt className="text-xs text-gray-600">Mốc ghi nhận đã thu</dt><dd className="text-sm">{captured ? formatDateTime(payment.paidAt) : 'Chưa có chứng cứ đã thu'}</dd></div>
              {payment.method === 'COD' && <div><dt className="text-xs text-gray-600">Đối soát COD</dt><dd className="text-sm">Chưa có dữ liệu đối soát</dd></div>}
              {payment.transactionId && <div className="min-w-0"><dt className="text-xs text-gray-600">Mã tham chiếu</dt><dd className="flex min-w-0 items-start gap-1 text-sm"><span className="break-all font-mono">{payment.transactionId}</span><CopyValueButton value={payment.transactionId} label="Sao chép mã tham chiếu" /></dd></div>}
            </dl>
            {payment.failureReason && <p role="status" className="break-words rounded bg-danger-50 p-2 text-sm text-danger-800">Không hoàn tất thanh toán. Kiểm tra lịch sử giao dịch.</p>}
          </section>
          <section className="min-w-0 rounded-lg border border-line bg-surface p-4" aria-label="Lịch sử giao dịch">
            <h2 className="mb-3 font-semibold text-gray-900">Lịch sử giao dịch</h2>
            <TransactionHistoryTable transactions={transactions} isLoading={transactionsLoading} isError={transactionsError} onRetry={onRetryTransactions} />
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <section className="min-w-0 space-y-2 rounded-lg border border-line bg-surface p-4" aria-label="Đơn hàng liên kết">
            <h2 className="font-semibold text-gray-900">Đơn hàng liên kết</h2>
            {canLinkOrder && payment.orderId && payment.orderCode
              ? <Link to={routes.orders.detail(payment.orderId)} className="inline-flex max-w-full items-start gap-1 break-all font-mono text-sm font-semibold text-primary-700 hover:underline">
                {payment.orderCode} <ArrowUpRight className="size-4 shrink-0" aria-hidden />
              </Link>
              : <p className="break-all font-mono text-sm">{payment.orderCode || 'Chưa có mã đơn'}</p>}
            {payment.customer.fullName && <p className="break-words text-sm text-gray-700">{payment.customer.fullName}</p>}
          </section>
          {audit}
        </aside>
      </div>
    </div>
  );
}
