import type {
  AnalyticsDataStatus,
  CustomerSegment,
  SegmentCustomer,
} from '../types/customerAnalytics.types';

export const segmentLabels: Record<CustomerSegment, string> = {
  NO_PURCHASE: 'No confirmed purchases',
  NEW_CUSTOMER: 'New customer',
  FREQUENT: 'Frequent',
  ACTIVE: 'Active',
  AT_RISK: 'At risk',
  DORMANT: 'Dormant',
};

export const segmentReasonLabels: Record<SegmentCustomer['reason'], string> = {
  NO_CONFIRMED_PURCHASE: 'No completed purchase with confirmed collection.',
  FIRST_PURCHASE_RECENT: 'First confirmed purchase is within the new customer window.',
  FREQUENCY_AND_RECENCY_MET: 'Meets both the purchase count and recency thresholds.',
  RECENT_PURCHASE: 'Last confirmed purchase is within the active window.',
  PURCHASE_OUTSIDE_ACTIVE_WINDOW: 'Last confirmed purchase is outside the active window.',
  PURCHASE_OUTSIDE_RECENT_WINDOW: 'Last confirmed purchase is outside the recent purchase window.',
};

export const analyticsStatusLabels: Record<AnalyticsDataStatus, string> = {
  COMPLETE: 'Complete',
  PENDING_RECONCILIATION: 'Pending reconciliation',
  OBSERVATION_IN_PROGRESS: 'Observation in progress',
  NO_ELIGIBLE_CUSTOMERS: 'No eligible customers',
  DATA_UNAVAILABLE: 'Data unavailable',
};

const vnd = new Intl.NumberFormat('en', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export function formatAnalyticsMoney(value: number) {
  return vnd.format(value);
}

export function formatAnalyticsCount(value: number | null) {
  return value == null ? 'Unavailable' : number.format(value);
}

export function formatAnalyticsRate(value: number | null) {
  return value == null ? 'Unavailable' : number.format(value) + '%';
}

export function formatAnalyticsTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
