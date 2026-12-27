import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { Badge } from '@/shared/components/ui/Badge';
import { AppError } from '@/shared/types/api.types';
import { formatMoney } from '@/shared/utils/formatMoney';
import { useCustomerPurchaseSummary } from '../hooks/useCustomerPurchaseSummary';

const count = (value: number) => value.toLocaleString('vi-VN');

export function CustomerSummary({ customerId }: { customerId: string }) {
  const { data: summary, isPending, isError, error, refetch } = useCustomerPurchaseSummary(customerId);

  if (isPending) {
    return <div role="status" aria-label="Đang tải tổng quan mua hàng"><SkeletonDetail /></div>;
  }
  if (isError) {
    const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';
    return <ErrorCard message={forbidden ? 'Bạn không có quyền xem tổng quan mua hàng.' : 'Không tải được tổng quan mua hàng.'}
      onRetry={forbidden ? undefined : () => void refetch()} />;
  }

  const { currency, period, reconciliation } = summary;
  const dateTime = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: period.timeZone,
  });
  const metrics = [
    { label: 'Đơn đã tạo', value: count(summary.ordersCreated) },
    { label: 'Mua thành công', value: count(summary.successfulPurchases) },
    { label: 'Thu ròng', value: formatMoney(summary.netCollected, currency) },
    {
      label: 'Lần mua gần nhất',
      value: summary.lastPurchaseAt
        ? <time dateTime={summary.lastPurchaseAt}>{dateTime.format(new Date(summary.lastPurchaseAt))}</time>
        : 'Chưa có giao dịch thành công',
    },
  ];
  const pending = reconciliation.status === 'PENDING';
  const reconciliationMetrics = [
    ['Số đơn COD chờ thu', count(reconciliation.ordersAwaitingCodCollection)],
    ['Giá trị COD chờ thu', formatMoney(reconciliation.codAwaitingCollectionAmount, currency)],
    ['Hoàn tiền đang xử lý', formatMoney(reconciliation.pendingRefundAmount, currency)],
    ['Đơn hủy chưa hoàn', formatMoney(reconciliation.cancelledUnrefundedAmount, currency)],
    ['Đơn thiếu dữ liệu xác minh', count(reconciliation.unverifiedOrderCount)],
  ] as const;

  return (
    <section aria-label="Tổng quan mua hàng" className="min-w-0 space-y-4">
      <div className="min-w-0 rounded-xl border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-base font-bold text-ink">Tổng quan mua hàng</h2>
          <p className="mt-0.5 text-xs text-gray-600">Trọn đời · {currency} · {period.timeZone}</p>
        </div>
        <div className="space-y-3 px-4 py-4">
          <h3 className="text-sm font-semibold text-ink">Chỉ số giao dịch</h3>
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map(({ label, value }) => (
              <div key={label} className="min-w-0 rounded-lg bg-gray-50 px-3 py-2.5">
                <dt className="text-xs text-gray-600">{label}</dt>
                <dd className="mt-1 font-semibold tabular-nums text-ink [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line pt-2.5 text-xs text-gray-600">
            Nguồn: đơn, thanh toán và hoàn tiền · Đến <time dateTime={period.asOf}>{dateTime.format(new Date(period.asOf))}</time>.
            Thu ròng là khoản đã xác minh đã thu, trừ số tiền đã hoàn. Không tính đơn thay thế.
          </p>
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-xl border border-line bg-white">
          <h3 className="border-b border-line px-4 py-3 text-sm font-bold text-ink">Các nội dung cần xử lý</h3>
          <p className="p-4 text-sm text-gray-700">
            {pending
              ? 'Có dữ liệu cần đối soát. Số liệu tổng hợp có thể trùng giữa các nhóm; khoản đã thu chưa hoàn của đơn hủy vẫn nằm trong thu ròng.'
              : 'Chưa ghi nhận vấn đề cần xử lý trong dữ liệu hiện có.'}
          </p>
        </section>
        <section aria-label="Tình trạng đối soát" className="min-w-0 rounded-xl border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h3 className="text-sm font-bold text-ink">Tình trạng đối soát</h3>
            <Badge variant={pending ? 'warning' : 'success'}>{pending ? 'Chờ đối soát' : 'Đủ dữ liệu'}</Badge>
          </div>
          <dl className="divide-y divide-line px-4 text-sm">
            {reconciliationMetrics.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 py-2">
                <dt className="text-gray-600">{label}</dt>
                <dd className="text-right font-semibold tabular-nums text-ink [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </section>
  );
}
