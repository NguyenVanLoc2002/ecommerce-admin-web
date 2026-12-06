import { Link, useLocation } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { Pagination } from '@/shared/components/table/Pagination';
import { Badge } from '@/shared/components/ui/Badge';
import type { CustomerSegmentPage } from '../types/customerAnalytics.types';
import {
  analyticsStatusLabels,
  formatAnalyticsCount,
  formatAnalyticsMoney,
  formatAnalyticsTime,
  segmentLabels,
  segmentReasonLabels,
} from './customerAnalyticsFormatting';

export function CustomerSegmentResults({
  data: { customers, metadata, windowStart, thresholds },
  setPage,
  setPageSize,
}: {
  data: CustomerSegmentPage;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}) {
  const { search } = useLocation();
  const timeZone = metadata.timeZone;
  const pageOutOfRange = customers.page >= Math.max(1, customers.totalPages);

  return (
    <div className="space-y-3">
      <div className="space-y-1 text-sm text-gray-600">
        <p>
          Order counts and net spend use the {thresholds.purchaseWindowDays}-day purchase window,
          from {formatAnalyticsTime(windowStart, timeZone)} to{' '}
          {formatAnalyticsTime(metadata.calculatedAt, timeZone)} (exclusive, {timeZone}).
        </p>
      </div>
      {pageOutOfRange || customers.items.length === 0 ? (
        <EmptyState
          title={pageOutOfRange ? 'This page is no longer available' : 'No matching customers'}
          action={
            pageOutOfRange ? { label: 'Go to first page', onClick: () => setPage(0) } : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200">
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Customer segment results"
          >
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Customer ID
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Group and reason
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Last confirmed purchase
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Successful orders
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Net spend
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Data status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {customers.items.map((customer) => (
                  <tr key={customer.customerId} className="align-top">
                    <th scope="row" className="min-w-44 px-4 py-3 font-normal">
                      <Link
                        to={routes.customers.detail(customer.customerId)}
                        state={{ customerListSearch: search, fromCustomerSegments: true }}
                        className="break-all font-mono text-xs font-medium text-primary-700 hover:underline"
                      >
                        {customer.customerId}
                      </Link>
                    </th>
                    <td className="min-w-52 px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="primary">{segmentLabels[customer.segment]}</Badge>
                        {customer.labels.includes('HIGH_VALUE') && (
                          <Badge variant="info">High value</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-gray-600">{segmentReasonLabels[customer.reason]}</p>
                    </td>
                    <td className="px-4 py-3">
                      {customer.lastPurchaseAt ? (
                        <time dateTime={customer.lastPurchaseAt}>
                          {formatAnalyticsTime(customer.lastPurchaseAt, timeZone)}
                        </time>
                      ) : (
                        'No confirmed purchase'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAnalyticsCount(customer.successfulPurchasesInWindow)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {formatAnalyticsMoney(customer.netCollectedInWindow)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          customer.dataStatus === 'PENDING_RECONCILIATION' ? 'warning' : 'default'
                        }
                      >
                        {analyticsStatusLabels[customer.dataStatus]}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={customers}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}
    </div>
  );
}
