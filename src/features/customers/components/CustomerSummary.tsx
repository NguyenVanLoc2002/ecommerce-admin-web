import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { Badge } from '@/shared/components/ui/Badge';
import { AppError } from '@/shared/types/api.types';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { formatMoney } from '@/shared/utils/formatMoney';
import { useCustomerPurchaseSummary } from '../hooks/useCustomerPurchaseSummary';

export function CustomerSummary({ customerId }: { customerId: string }) {
  const {
    data: summary,
    isPending,
    isError,
    error,
    refetch,
  } = useCustomerPurchaseSummary(customerId);

  if (isPending) {
    return (
      <div role="status" aria-label="Loading purchase summary">
        <SkeletonDetail />
      </div>
    );
  }

  if (isError) {
    const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';
    return (
      <div role="alert">
        <ErrorCard
          message={
            forbidden
              ? 'You do not have permission to view this purchase summary.'
              : 'Could not load the purchase summary.'
          }
          onRetry={forbidden ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const { currency, period, reconciliation } = summary;
  const dateTime = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: period.timeZone,
  });
  const metrics = [
    { label: 'Orders created', value: summary.ordersCreated.toLocaleString() },
    { label: 'Successful purchases', value: summary.successfulPurchases.toLocaleString() },
    { label: 'Net collected', value: formatMoney(summary.netCollected, currency) },
    {
      label: 'Last purchase',
      value: summary.lastPurchaseAt ? (
        <time dateTime={summary.lastPurchaseAt}>
          {dateTime.format(new Date(summary.lastPurchaseAt))}
        </time>
      ) : (
        'No successful purchases yet'
      ),
    },
  ];

  return (
    <section aria-label="Purchase summary" className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Purchase summary</h2>
        <p className="mt-1 text-sm text-gray-600">
          {formatEnumLabel(period.type)} · {currency} · As of{' '}
          <time dateTime={period.asOf}>{dateTime.format(new Date(period.asOf))}</time> (
          {period.timeZone})
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value }) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white p-4">
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="mt-1 break-words font-semibold text-gray-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {reconciliation.status === 'PENDING' && (
        <section
          aria-label="Pending reconciliation"
          className="space-y-3 rounded-lg border border-warning-200 bg-white p-4"
        >
          <h3>
            <Badge variant="warning">Pending reconciliation</Badge>
          </h3>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
            {reconciliation.ordersAwaitingCodCollection > 0 && (
              <div>
                <dt>COD awaiting collection</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(reconciliation.codAwaitingCollectionAmount, currency)} ·{' '}
                  {reconciliation.ordersAwaitingCodCollection.toLocaleString()}{' '}
                  {reconciliation.ordersAwaitingCodCollection === 1 ? 'order' : 'orders'}
                </dd>
              </div>
            )}
            {reconciliation.pendingRefundAmount > 0 && (
              <div>
                <dt>Pending refunds</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(reconciliation.pendingRefundAmount, currency)}
                </dd>
              </div>
            )}
            {reconciliation.cancelledUnrefundedAmount > 0 && (
              <div>
                <dt>Unrefunded on cancelled orders</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(reconciliation.cancelledUnrefundedAmount, currency)}
                </dd>
              </div>
            )}
            {reconciliation.unverifiedOrderCount > 0 && (
              <div>
                <dt>Orders with unverified payments or refunds</dt>
                <dd className="font-semibold tabular-nums">
                  {reconciliation.unverifiedOrderCount.toLocaleString()}
                </dd>
              </div>
            )}
          </dl>
          <p className="text-sm text-gray-600">
            These categories can overlap. Unrefunded amounts on cancelled orders are included in net
            collected.
          </p>
        </section>
      )}
    </section>
  );
}
