import { Badge } from '@/shared/components/ui/Badge';
import type {
  OfferUsageReport,
  RepeatPurchaseRate,
  RepeatPurchaseReport,
} from '../types/customerAnalytics.types';
import {
  analyticsStatusLabels,
  formatAnalyticsCount,
  formatAnalyticsRate,
  formatAnalyticsTime,
} from './customerAnalyticsFormatting';

function RepeatPurchaseRow({ label, rate }: { label: string; rate: RepeatPurchaseRate }) {
  return (
    <tr>
      <th scope="row" className="px-4 py-3 text-left font-medium">
        {label}
      </th>
      <td className="px-4 py-3 text-right tabular-nums">{formatAnalyticsRate(rate.ratePercent)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{formatAnalyticsCount(rate.numerator)}</td>
      <td className="px-4 py-3 text-right tabular-nums">
        {formatAnalyticsCount(rate.denominator)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{formatAnalyticsCount(rate.observing)}</td>
      <td className="px-4 py-3">
        <Badge>{analyticsStatusLabels[rate.dataStatus]}</Badge>
      </td>
    </tr>
  );
}

export function RepeatPurchaseResults({ report }: { report: RepeatPurchaseReport }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">
        Nhóm mua lần đầu từ {report.period.from} đến trước {report.period.to} ({report.metadata.timeZone}).
        Tỷ lệ chỉ tính khách đã đủ {report.observationDays} ngày quan sát.
      </p>
      <div
        className="overflow-x-auto rounded-lg border border-gray-200"
        tabIndex={0}
        role="region"
        aria-label="Kết quả mua lại"
      >
        <table className="w-full min-w-[660px] text-sm">
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th scope="col" className="px-4 py-3">
                Nhóm mua lần đầu
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Tỷ lệ mua lại
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Khách mua lại
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Khách đủ điều kiện
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Đang quan sát
              </th>
              <th scope="col" className="px-4 py-3">
                Trạng thái dữ liệu
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 border-t border-gray-200">
            <RepeatPurchaseRow label="Tất cả nhóm" rate={report.total} />
            {report.cohorts.map(({ month, result }) => (
              <RepeatPurchaseRow key={month} label={month} rate={result} />
            ))}
          </tbody>
        </table>
      </div>
      {report.cohorts.length === 0 && (
        <p className="text-sm text-gray-600">Chưa có nhóm trong kỳ.</p>
      )}
    </div>
  );
}

export function OfferUsageResults({ report }: { report: OfferUsageReport }) {
  return (
    <div className="space-y-3" aria-live="polite">
      <Badge>{analyticsStatusLabels[report.dataStatus]}</Badge>
      {report.dataStatus === 'DATA_UNAVAILABLE' && (
        <p className="text-sm text-gray-600">
          Chưa có dữ liệu lượt nhận để lập báo cáo.
        </p>
      )}
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt>Tỷ lệ sử dụng</dt>
          <dd className="font-medium">{formatAnalyticsRate(report.ratePercent)}</dd>
        </div>
        <div>
          <dt>Khách đã dùng ưu đãi</dt>
          <dd className="font-medium">{formatAnalyticsCount(report.numerator)}</dd>
        </div>
        <div>
          <dt>Người nhận đủ điều kiện</dt>
          <dd className="font-medium">{formatAnalyticsCount(report.denominator)}</dd>
        </div>
      </dl>
      <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">
        Dữ liệu đến {formatAnalyticsTime(report.metadata.calculatedAt, report.metadata.timeZone)} ({report.metadata.timeZone}),
        theo dõi {report.observationDays} ngày · Chính sách {report.metadata.policyVersion}.
      </p>
    </div>
  );
}
