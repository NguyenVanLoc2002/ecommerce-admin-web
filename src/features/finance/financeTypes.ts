export const metricKeys = [
  'RECORDED_COLLECTED', 'RECORDED_REFUNDED', 'NET_RECORDED', 'ORDER_GROSS',
  'CANCELLED_VALUE', 'OUTSTANDING', 'COD_AWAITING_COLLECTION', 'COD_RECONCILIATION',
] as const;
export type MetricKey = (typeof metricKeys)[number];
export type Method = 'ALL' | 'COD' | 'ONLINE';
export type DetailMethod = Exclude<Method, 'ALL'> | 'EXCHANGE';
export type Coverage = 'AVAILABLE' | 'PARTIAL' | 'NOT_AVAILABLE';
export interface FinanceFilter { fromDate: string; toDate: string; method: Method }
export interface Metric {
  coverage: Coverage;
  value: string | null;
  knownSubtotal: string | null;
  knownCount: number;
  missingCount: number | null;
  undatedEvidence: boolean;
  reason: string | null;
  basis: string;
}
export interface Series { date: string | null; method: DetailMethod | null; metrics: Record<MetricKey, Metric> }
export interface Summary extends FinanceFilter {
  reportToken: string; expiresAt: string; asOf: string;
  fromInclusive: string; toExclusive: string;
  zone: string; currency: 'VND'; basis: 'RECORDED'; scope: 'GLOBAL';
  metrics: Record<MetricKey, Metric>; series: Series[]; byMethod: Series[];
}
export interface Row {
  kind: 'COLLECTION' | 'REFUND' | 'ORDER';
  id: string; orderCode: string; paymentCode: string | null; refundCode: string | null;
  method: DetailMethod; recordedAt: string; source: string; sourceStatus: string;
  signedAmount: string | null; metricContribution: string | null; coverage: Coverage;
}
export interface Detail {
  reportToken: string; metricKey: MetricKey; asOf: string; metric: Metric;
  page: number; size: number; totalRows: number; rows: Row[];
}
function validMoney(value: unknown): value is string {
  return typeof value === 'string' && /^-?\d+(?:\.\d{1,2})?$/.test(value);
}
export function validMetric(value: unknown): value is Metric {
  if (value == null || typeof value !== 'object') return false;
  const m = value as Metric;
  return ['AVAILABLE','PARTIAL','NOT_AVAILABLE'].includes(m.coverage)
    && (m.coverage === 'AVAILABLE' ? validMoney(m.value) : m.value == null)
    && (m.knownSubtotal == null || validMoney(m.knownSubtotal))
    && Number.isSafeInteger(m.knownCount) && m.knownCount >= 0
    && (m.missingCount == null || (Number.isSafeInteger(m.missingCount) && m.missingCount >= 0))
    && typeof m.undatedEvidence === 'boolean';
}
function validMetrics(value: unknown): value is Record<MetricKey, Metric> {
  return value != null && typeof value === 'object' && metricKeys.every(key => validMetric((value as Record<string, unknown>)[key]));
}
export function validSummary(s: Summary, f: FinanceFilter) {
  return s != null && s.reportToken && typeof s.reportToken === 'string'
    && s.fromDate === f.fromDate && s.toDate === f.toDate && s.method === f.method
    && s.zone === 'Asia/Ho_Chi_Minh' && s.currency === 'VND' && s.basis === 'RECORDED' && s.scope === 'GLOBAL'
    && Number.isFinite(Date.parse(s.asOf)) && Number.isFinite(Date.parse(s.expiresAt))
    && validMetrics(s.metrics) && Array.isArray(s.series) && Array.isArray(s.byMethod)
    && s.series.every(x => typeof x.date === 'string' && x.date >= f.fromDate && x.date <= f.toDate && validMetrics(x.metrics))
    && s.byMethod.every(x => ['COD','ONLINE','EXCHANGE'].includes(x.method ?? '') && validMetrics(x.metrics));
}
export function validDetail(d: Detail, s: Summary, metric: MetricKey, page: number) {
  return d != null && d.reportToken === s.reportToken && d.asOf === s.asOf && d.metricKey === metric
    && d.page === page && d.size === 25 && Number.isSafeInteger(d.totalRows) && d.totalRows >= 0
    && validMetric(d.metric) && Array.isArray(d.rows) && d.rows.length <= d.size
    && d.rows.every(r => typeof r.id === 'string' && typeof r.orderCode === 'string'
      && ['COLLECTION','REFUND','ORDER'].includes(r.kind) && ['COD','ONLINE','EXCHANGE'].includes(r.method)
      && Number.isFinite(Date.parse(r.recordedAt)) && ['AVAILABLE','NOT_AVAILABLE'].includes(r.coverage)
      && (r.coverage === 'AVAILABLE' ? validMoney(r.signedAmount) && validMoney(r.metricContribution) : r.signedAmount == null && r.metricContribution == null));
}
