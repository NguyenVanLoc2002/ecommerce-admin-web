import type {
  Money,
  RefundAction,
  RefundCapabilities,
  RefundCase,
  RefundState,
  ReasonCategory,
  EvidenceSource,
} from './refundCaseService';

export const stateLabels: Record<RefundState, string> = {
  REQUESTED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  EXECUTING: 'Đang xử lý',
  UNKNOWN: 'Chưa xác định',
  VERIFY_PENDING: 'Chờ đối soát',
  SETTLED: 'Đã xác nhận hoàn',
  CANCELLED: 'Đã hủy yêu cầu',
};
export const reasonLabels: Record<ReasonCategory, string> = {
  PREPAID_CANCELLED: 'Hủy hợp lệ đơn đã trả tiền',
  PREPAID_ERROR: 'Sai sót nghiệp vụ (trả trước)',
  COD_PAID: 'COD đã thu có lý do nghiệp vụ',
};
export const evidenceSourceLabels: Record<EvidenceSource, string> = {
  BANK_TRANSFER_RECEIPT: 'Chứng từ chuyển khoản ngân hàng',
  PROVIDER_TRANSACTION_RECORD: 'Bản ghi giao dịch nhà cung cấp',
  SIGNED_INTERNAL_COD_RECEIPT: 'Biên nhận COD nội bộ có xác nhận',
};
// Accept a real calendar instant only with a timezone explicitly written on the evidence.
// Keep the original string (including offset); never infer browser locale or substitute verification time.
export function isExplicitOffsetTime(value: string | null | undefined): value is string {
  if (!value) return false;
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(
      value,
    );
  if (!match || value.endsWith('-00:00')) return false;
  const [, year, month, day, hour, minute, second, zone] = match;
  const y = Number(year),
    m = Number(month),
    d = Number(day);
  if (
    y < 1 ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  )
    return false;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const maxDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  if (d > maxDay) return false;
  if (zone !== 'Z') {
    const offsetHour = Number(zone.slice(1, 3));
    const offsetMinute = Number(zone.slice(4));
    if (offsetHour > 18 || offsetMinute > 59 || (offsetHour === 18 && offsetMinute !== 0))
      return false;
  }
  return Number.isFinite(Date.parse(value));
}
export function evidenceTime(value: string | null | undefined) {
  return isExplicitOffsetTime(value) ? value.replace('T', ' ') : 'Chưa có dữ liệu';
}
export function evidenceSourceLabel(source: EvidenceSource | null | undefined) {
  return source && Object.prototype.hasOwnProperty.call(evidenceSourceLabels, source)
    ? evidenceSourceLabels[source]
    : 'Chưa có dữ liệu';
}
export function completeEvidenceTime(record: RefundCase) {
  return Boolean(
    record.evidenceSource &&
    Object.prototype.hasOwnProperty.call(evidenceSourceLabels, record.evidenceSource) &&
    isExplicitOffsetTime(record.actualTransferAt) &&
    isExplicitOffsetTime(record.evidenceRecordedAt) &&
    record.evidenceRevision &&
    record.evidenceRevision === record.writeVersion,
  );
}
// The Backend determines chronology using exact instants and trusted milestones.
// Do not infer a paidAt offset or compare nanosecond evidence with JS millisecond precision.
export function verificationChronologyReady(record: RefundCase) {
  return Boolean(
    completeEvidenceTime(record) &&
    record.chronologyStatus === 'DOCUMENTARY_CONFIRMATION_REQUIRED' &&
    record.collectionChronology === 'DOCUMENTARY_CONFIRMATION_REQUIRED' &&
    isExplicitOffsetTime(record.collectionObservedAt) &&
    isExplicitOffsetTime(record.approvedAt),
  );
}
export function chronologyBlockedMessage(record: RefundCase) {
  if (record.chronologyStatus === 'CONTRADICTORY')
    return 'Trình tự thời gian mâu thuẫn. Không xác nhận đã hoàn.';
  if (
    record.chronologyStatus === 'MISSING_TRUSTED_MILESTONE' ||
    !isExplicitOffsetTime(record.collectionObservedAt) ||
    !isExplicitOffsetTime(record.approvedAt)
  )
    return 'Thiếu mốc thời gian thu tiền đã quan sát hoặc phê duyệt đáng tin cậy. Không xác nhận đã hoàn.';
  return 'Chưa đủ bằng chứng hợp lệ và phiên bản hiện tại để xác nhận đã hoàn.';
}
export const actionLabels: Record<RefundAction, string> = {
  approve: 'Duyệt yêu cầu',
  reject: 'Từ chối yêu cầu',
  begin: 'Bắt đầu xử lý thủ công',
  'submit-evidence': 'Ghi nhận chứng từ',
  'mark-unknown': 'Ghi nhận chưa xác định',
  verify: 'Xác nhận đối soát hoàn tiền',
  release: 'Xác minh không ghi nợ và giải phóng',
  cancel: 'Hủy yêu cầu',
};
export const permissionForAction: Record<RefundAction, keyof RefundCapabilities> = {
  approve: 'canApprove',
  reject: 'canApprove',
  begin: 'canExecute',
  'submit-evidence': 'canExecute',
  'mark-unknown': 'canExecute',
  verify: 'canVerify',
  release: 'canVerify',
  cancel: 'canRequest',
};
export function availableAction(
  record: RefundCase,
  caps: RefundCapabilities | undefined,
  action: RefundAction,
) {
  return Boolean(
    caps?.enabled &&
    caps.canRead &&
    caps[permissionForAction[action]] &&
    record.allowedActions?.includes(action),
  );
}
export function exactSourceMoney(value: Money | null | undefined): value is Money {
  // New F08 DTOs serialize decimal values as strings. Legacy numeric fixtures are
  // readable only in the cents-safe JS range; never manufacture precision.
  return (
    value != null &&
    /^\d+(\.\d+)?$/.test(String(value)) &&
    (typeof value === 'string' ||
      (Number.isFinite(value) && value <= Number.MAX_SAFE_INTEGER / 100))
  );
}
export function refundMoney(value: Money | null | undefined, currency?: string | null) {
  if (!exactSourceMoney(value) || !currency || !/^[A-Z]{3}$/.test(currency))
    return 'Chưa có dữ liệu';
  // Render source value without changing currency or silently rounding decimal digits.
  const [whole, fraction] = String(value).split('.');
  return (
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fraction ? ',' + fraction : '') + ' ' + currency
  );
}
export function decimalMoney(value: string): boolean {
  return /^\d+(\.\d+)?$/.test(value) && value.length <= 40 && /[1-9]/.test(value);
}
function scaled(value: string, places: number): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(places, '0'));
}
export function compareMoney(a: string, b: Money): number | null {
  if (!exactSourceMoney(b)) return null;
  const right = String(b);
  if (
    !/^\d+(\.\d+)?$/.test(a) ||
    !/^\d+(\.\d+)?$/.test(right) ||
    a.length > 40 ||
    right.length > 40
  )
    return null;
  const scale = Math.max(a.split('.')[1]?.length ?? 0, right.split('.')[1]?.length ?? 0);
  const l = scaled(a, scale);
  const r = scaled(right, scale);
  return l < r ? -1 : l > r ? 1 : 0;
}
