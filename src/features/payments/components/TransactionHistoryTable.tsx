import { RefreshCw } from 'lucide-react';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { cn } from '@/shared/utils/cn';
import type { PaymentTransaction } from '../types/payment.types';
import { paymentTransactionStatusLabel, paymentTransactionTypeLabel } from '../utils/paymentPresentation';

interface TransactionHistoryTableProps {
  transactions: PaymentTransaction[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

const STATUS_STYLES: Record<string, string> = {
  SUCCESS: 'bg-success-50 text-success-700 ring-success-200',
  SUCCEEDED: 'bg-success-50 text-success-700 ring-success-200',
  COMPLETED: 'bg-success-50 text-success-700 ring-success-200',
  PENDING: 'bg-warning-50 text-warning-700 ring-warning-200',
  PROCESSING: 'bg-warning-50 text-warning-700 ring-warning-200',
  FAILED: 'bg-danger-50 text-danger-700 ring-danger-200',
  ERROR: 'bg-danger-50 text-danger-700 ring-danger-200',
  REFUNDED: 'bg-gray-100 text-gray-700 ring-gray-200',
  CANCELLED: 'bg-gray-100 text-gray-700 ring-gray-200',
};

function StatusPill({ status }: { status: string }) {
  const key = status.toUpperCase();
  const style = STATUS_STYLES[key] ?? 'bg-gray-100 text-gray-700 ring-gray-200';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        style,
      )}
    >
      {paymentTransactionStatusLabel(key)}
    </span>
  );
}

export function TransactionHistoryTable({
  transactions,
  isLoading,
  isError,
  onRetry,
}: TransactionHistoryTableProps) {
  if (isLoading) return <SkeletonTable rows={3} />;

  if (isError) {
    return <ErrorCard onRetry={onRetry} />;
  }

  if (!transactions || transactions.length === 0) {
    return (
      <EmptyState
        icon={<RefreshCw className="h-8 w-8" />}
        title="Chưa có giao dịch"
        message="Giao dịch xuất hiện khi hệ thống bắt đầu xử lý thanh toán."
      />
    );
  }

  return (
    <div className="min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng lịch sử giao dịch có thể cuộn ngang">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100">
            <th className="pb-2 pr-4 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Loại giao dịch</th>
            <th className="pb-2 pr-4 text-right text-xs font-medium uppercase tracking-wide text-gray-500">Số tiền</th>
            <th className="pb-2 pr-4 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Trạng thái</th>
            <th className="pb-2 pr-4 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Nhà cung cấp</th>
            <th className="pb-2 pr-4 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Mã tham chiếu</th>
            <th className="pb-2 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Thời điểm</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {transactions.map((tx) => (
            <tr key={tx.id}>
              <td className="py-2.5 pr-4 text-sm font-semibold text-gray-800">
                {tx.referenceType === 'LATE_SUCCESS_AFTER_CANCEL' ? 'Cần xử lý hoàn tiền' : paymentTransactionTypeLabel(tx.type)}
                {tx.referenceType === 'LATE_SUCCESS_AFTER_CANCEL' && (
                  <p className="mt-1 text-xs font-normal text-warning-800">
                    Đã nhận tiền sau khi hủy đơn. Đối chiếu giao dịch trước khi xử lý hoàn tiền.
                  </p>
                )}
              </td>
              <td className="py-2.5 pr-4 text-right text-sm font-semibold tabular-nums text-gray-900">
                {formatMoney(tx.amount)}
              </td>
              <td className="py-2.5 pr-4">
                <StatusPill status={tx.status} />
              </td>
              <td className="py-2.5 pr-4 text-xs text-gray-600">{tx.provider || '—'}</td>
              <td className="py-2.5 pr-4">
                {tx.gatewayRef ? (
                  <span className="break-all font-mono text-xs text-gray-500">{tx.gatewayRef}</span>
                ) : (
                  <span className="text-gray-300">—</span>
                )}
              </td>
              <td className="py-2.5 whitespace-nowrap text-xs text-gray-500">
                {formatDateTime(tx.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
