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
        First confirmed purchase from {report.period.from} to {report.period.to} (exclusive,{' '}
        {report.metadata.timeZone}). The rate covers customers who have completed the{' '}
        {report.observationDays}-day observation window.
      </p>
      <div
        className="overflow-x-auto rounded-lg border border-gray-200"
        tabIndex={0}
        role="region"
        aria-label="Repeat purchase results"
      >
        <table className="w-full min-w-[660px] text-sm">
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th scope="col" className="px-4 py-3">
                First-purchase cohort
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Repeat rate
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Repeat buyers
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Eligible customers
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Still observing
              </th>
              <th scope="col" className="px-4 py-3">
                Data status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 border-t border-gray-200">
            <RepeatPurchaseRow label="All cohorts" rate={report.total} />
            {report.cohorts.map(({ month, result }) => (
              <RepeatPurchaseRow key={month} label={month} rate={result} />
            ))}
          </tbody>
        </table>
      </div>
      {report.cohorts.length === 0 && (
        <p className="text-sm text-gray-600">No cohorts in this period.</p>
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
          Offer receipt records are unavailable for reporting.
        </p>
      )}
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt>Usage rate</dt>
          <dd className="font-medium">{formatAnalyticsRate(report.ratePercent)}</dd>
        </div>
        <div>
          <dt>Customers who used the offer</dt>
          <dd className="font-medium">{formatAnalyticsCount(report.numerator)}</dd>
        </div>
        <div>
          <dt>Eligible recipients</dt>
          <dd className="font-medium">{formatAnalyticsCount(report.denominator)}</dd>
        </div>
      </dl>
    </div>
  );
}
