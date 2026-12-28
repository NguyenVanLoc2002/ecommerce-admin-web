import type { FinanceFilter, Metric, MetricKey, Method } from './financeTypes';

export const metricCopy: Record<MetricKey, [string, string]> = {
  RECORDED_COLLECTED: ['Tiền thu ghi nhận', 'Theo lúc ghi nhận thu'],
  RECORDED_REFUNDED: ['Tiền hoàn ghi nhận', 'Theo lúc ghi nhận hoàn'],
  NET_RECORDED: ['Thu ròng', 'Tiền thu trừ tiền hoàn'],
  ORDER_GROSS: ['Giá trị đơn hàng', 'Giá trị gốc của đơn trong kỳ'],
  CANCELLED_VALUE: ['Giá trị đơn đã hủy', 'Đơn trong kỳ đã hủy tại thời điểm báo cáo'],
  OUTSTANDING: ['Chưa thanh toán', 'Nghĩa vụ thanh toán còn lại tại thời điểm báo cáo'],
  COD_AWAITING_COLLECTION: ['COD chờ thu', 'Thuộc giá trị chưa thanh toán'],
  COD_RECONCILIATION: ['COD chờ đối soát', 'Chưa có nguồn đối soát có thẩm quyền'],
};
export const methodCopy = { ALL: 'Tất cả', COD: 'Thu tiền khi giao hàng (COD)', ONLINE: 'Trực tuyến', EXCHANGE: 'Đổi hàng (không thu tiền)' } as const;
export const primaryMetrics = ['RECORDED_COLLECTED', 'RECORDED_REFUNDED', 'NET_RECORDED'] as const;
export const secondaryMetrics = ['ORDER_GROSS','CANCELLED_VALUE','OUTSTANDING','COD_AWAITING_COLLECTION','COD_RECONCILIATION'] as const;
export function formatFinanceMoney(value: string | null | undefined) {
  if (value == null || !/^-?\d+(?:\.\d{1,2})?$/.test(value)) return '—';
  const [whole, fraction] = value.replace(/^-/,'').split('.');
  const sign = value.startsWith('-') ? '−' : '';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  return sign + grouped + (fraction && Number(fraction) !== 0 ? ',' + fraction : '') + ' ₫';
}
export function minorUnits(value: string | null | undefined) {
  if (value == null || !/^-?\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction=''] = value.replace(/^-/,'').split('.');
  const minor = BigInt(whole)*100n + BigInt(fraction.padEnd(2,'0'));
  return value.startsWith('-') ? -minor : minor;
}
export function metricValue(m: Metric) { return m.coverage === 'AVAILABLE' ? formatFinanceMoney(m.value) : '—'; }
export function metricEvidence(m: Metric) {
  if (m.coverage === 'AVAILABLE') return '';
  if (m.reason === 'NO_AUTHORITATIVE_RECONCILIATION_SOURCE') return 'Chưa có nguồn đối soát';
  if (m.coverage === 'PARTIAL') return `Phần đã xác định: ${formatFinanceMoney(m.knownSubtotal)}`;
  return 'Chưa đủ dữ liệu xác định';
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function calendarDate(value: string) {
  if (!DATE_RE.test(value)) return NaN;
  const t = Date.parse(value+'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === value ? t : NaN;
}
export function vietnamToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(now);
  const get = (type: string) => parts.find(p=>p.type===type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function defaultFilter(now = new Date()): FinanceFilter {
  const toDate = vietnamToday(now);
  return { toDate, fromDate:new Date(calendarDate(toDate)-29*86400000).toISOString().slice(0,10),method:'ALL' };
}
export function filterError(f: FinanceFilter, today=vietnamToday()) {
  if (!['ALL','COD','ONLINE'].includes(f.method)) return 'Phương thức thanh toán không hợp lệ.';
  const from=calendarDate(f.fromDate),to=calendarDate(f.toDate);
  if (!Number.isFinite(from)||!Number.isFinite(to)||f.toDate>today||from>to) return 'Chọn kỳ ngày hợp lệ (không vượt quá hôm nay).';
  if (to-from>=90*86400000) return 'Chọn kỳ tối đa 90 ngày.';
  return '';
}
export function readFilter(query: URLSearchParams) {
  const defaults=defaultFilter();
  const method=query.get('method') ?? 'ALL';
  return { fromDate:query.get('fromDate') ?? defaults.fromDate, toDate:query.get('toDate') ?? defaults.toDate,
    method: method as Method };
}
export function paramsFor(filter: FinanceFilter, extra: Record<string,string|undefined> = {}) {
  const query=new URLSearchParams({fromDate:filter.fromDate,toDate:filter.toDate,method:filter.method});
  Object.entries(extra).forEach(([k,v])=>{if(v!=null)query.set(k,v);});
  return query;
}
export function filterKey(f: FinanceFilter) { return `${f.fromDate}|${f.toDate}|${f.method}`; }
export function dateLabel(date: string) { return DATE_RE.test(date) ? date.split('-').reverse().join('/') : date; }
export function parseFinanceDay(text: string) {
  const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if(!match)return '';
  const iso=match[3]+'-'+match[2]+'-'+match[1];
  return Number.isFinite(calendarDate(iso)) ? iso : '';
}
export function timeLabel(iso: string) {
  if (!Number.isFinite(Date.parse(iso))) return '—';
  return new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
}
