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
          {metadata.currency} · {timeZone} · Chính sách {metadata.policyVersion} · Đến {formatAnalyticsTime(metadata.calculatedAt, timeZone)}.
        </p>
        <p>
          Kỳ mua {thresholds.purchaseWindowDays} ngày, từ {formatAnalyticsTime(windowStart, timeZone)}
          {' '}đến trước {formatAnalyticsTime(metadata.calculatedAt, timeZone)}.
        </p>
      </div>
      {pageOutOfRange || customers.items.length === 0 ? (
        <EmptyState
          title={pageOutOfRange ? 'Trang này không còn dữ liệu' : 'Không có khách hàng phù hợp'}
          action={
            pageOutOfRange ? { label: 'Về trang đầu', onClick: () => setPage(0) } : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200">
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Kết quả phân khúc khách hàng"
          >
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Mã khách hàng
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Phân khúc / lý do
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Lần mua gần nhất
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Đơn thành công
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Thu ròng
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Trong kỳ (đơn / thu ròng)
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Trạng thái dữ liệu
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
                          <Badge variant="info">Giá trị cao</Badge>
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
                        'Chưa có giao dịch xác nhận'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatAnalyticsCount(customer.dataStatus === 'DATA_UNAVAILABLE' ? null : customer.successfulPurchasesLifetime)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {customer.dataStatus === 'DATA_UNAVAILABLE' ? 'Chưa có dữ liệu' : formatAnalyticsMoney(customer.netCollectedLifetime)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {customer.dataStatus === 'DATA_UNAVAILABLE' ? 'Chưa có dữ liệu'
                        : `${formatAnalyticsCount(customer.successfulPurchasesInWindow)} / ${formatAnalyticsMoney(customer.netCollectedInWindow)}`}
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
