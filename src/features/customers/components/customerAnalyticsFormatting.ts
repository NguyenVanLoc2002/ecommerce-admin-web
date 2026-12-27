import type {
  AnalyticsDataStatus,
  CustomerSegment,
  SegmentCustomer,
} from '../types/customerAnalytics.types';

export const segmentLabels: Record<CustomerSegment, string> = {
  NO_PURCHASE: 'Chưa mua',
  NEW_CUSTOMER: 'Khách mới',
  FREQUENT: 'Mua thường xuyên',
  ACTIVE: 'Đang hoạt động',
  AT_RISK: 'Có nguy cơ rời',
  DORMANT: 'Ngừng tương tác',
};

export const segmentReasonLabels: Record<SegmentCustomer['reason'], string> = {
  NO_CONFIRMED_PURCHASE: 'Chưa có giao dịch hoàn tất được xác nhận thu.',
  FIRST_PURCHASE_RECENT: 'Lượt mua xác nhận đầu tiên còn trong kỳ khách mới.',
  FREQUENCY_AND_RECENCY_MET: 'Đạt ngưỡng số đơn và thời gian mua gần nhất.',
  RECENT_PURCHASE: 'Lần mua xác nhận còn trong kỳ hoạt động.',
  PURCHASE_OUTSIDE_ACTIVE_WINDOW: 'Lần mua xác nhận đã ngoài kỳ hoạt động.',
  PURCHASE_OUTSIDE_RECENT_WINDOW: 'Lần mua xác nhận đã ngoài kỳ gần đây.',
};

export const analyticsStatusLabels: Record<AnalyticsDataStatus, string> = {
  COMPLETE: 'Đủ dữ liệu',
  PENDING_RECONCILIATION: 'Chờ đối soát',
  OBSERVATION_IN_PROGRESS: 'Đang quan sát',
  NO_ELIGIBLE_CUSTOMERS: 'Chưa có khách đủ điều kiện',
  DATA_UNAVAILABLE: 'Chưa có dữ liệu',
};

const vnd = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

export function formatAnalyticsMoney(value: number) {
  return vnd.format(value);
}

export function formatAnalyticsCount(value: number | null) {
  return value == null ? 'Chưa có dữ liệu' : number.format(value);
}

export function formatAnalyticsRate(value: number | null) {
  return value == null ? 'Chưa có dữ liệu' : number.format(value) + '%';
}

export function formatAnalyticsTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
