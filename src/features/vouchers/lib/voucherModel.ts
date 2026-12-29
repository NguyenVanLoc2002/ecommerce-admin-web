import { isAxiosError } from 'axios';
import { AppError } from '@/shared/types/api.types';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatPercentagePoints } from '@/shared/utils/displayFormat';
import type { Voucher } from '../types/voucher.types';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** API timestamps are UTC LocalDateTime without a suffix; editors use giờ Việt Nam. */
export function fromVoucherTimestamp(value: string) {
  const timestamp = Date.parse(`${value}Z`);
  if (!Number.isFinite(timestamp)) return { day: '', time: '' };
  const [date, time] = new Date(timestamp + VN_OFFSET_MS).toISOString().split('T');
  return { day: formatVoucherDay(date), time: time.slice(0, 5) };
}

export function formatVoucherDay(iso?: string) {
  return iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : '';
}

export function parseVoucherDay(text: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match || Number(match[3]) < 1) return undefined;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

export function toVoucherTimestamp(day: string, time: string) {
  const iso = parseVoucherDay(day);
  if (!iso || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time.trim())) return undefined;
  const timestamp = new Date(Date.parse(`${iso}T${time.trim()}:00Z`) - VN_OFFSET_MS).toISOString();
  return /^\d{4}-/.test(timestamp) && !timestamp.startsWith('0000') ? timestamp.slice(0, 19) : undefined;
}

export function voucherDiscount(voucher?: Pick<Voucher, 'discountType' | 'discountValue'>) {
  if (!voucher) return '—';
  return voucher.discountType === 'PERCENTAGE'
    ? formatPercentagePoints(voucher.discountValue)
    : formatMoney(voucher.discountValue);
}

export function voucherEffect(voucher: Voucher, now = Date.now()) {
  if (!voucher.active) return 'Đã ngừng sử dụng';
  const start = Date.parse(`${voucher.startDate}Z`);
  const end = Date.parse(`${voucher.endDate}Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Chưa xác định kỳ hiệu lực';
  if (now < start) return 'Chưa đến kỳ';
  if (now > end) return 'Hết hạn';
  if (voucher.usageLimit != null && voucher.usageCount >= voucher.usageLimit) return 'Hết lượt';
  return 'Trong kỳ · còn lượt';
}

export function classifyVoucherWriteError(error: unknown) {
  const code = error instanceof AppError ? error.code : undefined;
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (code === 'VOUCHER_CODE_ALREADY_EXISTS') return 'duplicate';
  if (status === 403 || ['FORBIDDEN', 'ACCOUNT_DISABLED', 'CSRF_TOKEN_INVALID'].includes(code ?? '')) return 'forbidden';
  if (status === 404 || ['VOUCHER_NOT_FOUND', 'PROMOTION_NOT_FOUND', 'NOT_FOUND'].includes(code ?? '')) return 'missing';
  if (status === 409 || ['CONFLICT', 'CONCURRENT_MODIFICATION'].includes(code ?? '')) return 'conflict';
  if ((status != null && status >= 500) || (isAxiosError(error) && status == null)
    || ['INTERNAL_ERROR', 'INTERNAL_SERVER_ERROR', 'SERVICE_UNAVAILABLE'].includes(code ?? '')) return 'uncertain';
  return 'invalid';
}

export const voucherWriteMessages = {
  unversioned: 'Thiếu phiên bản mã giảm giá. Hãy tải lại bản ghi trước khi lưu.',
  duplicate: 'Mã giảm giá này đã được sử dụng.',
  forbidden: 'Bạn không còn quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy bản ghi. Hãy tải lại trước khi tiếp tục.',
  conflict: 'Dữ liệu đã thay đổi hoặc bị trùng. Hãy đối chiếu bản ghi mới nhất trước khi thao tác lại.',
  uncertain: 'Chưa xác nhận được kết quả. Không gửi lại ngay; hãy đối chiếu danh sách hoặc tải lại bản ghi.',
  invalid: 'Không thể lưu thay đổi. Kiểm tra các trường và thử lại.',
} as const;

export function voucherReadError(error: unknown) {
  const kind = classifyVoucherWriteError(error);
  if (kind === 'forbidden') return 'Bạn không có quyền xem dữ liệu mã giảm giá.';
  if (kind === 'missing') return 'Không tìm thấy mã giảm giá hoặc bản ghi đã xóa.';
  return 'Không tải được dữ liệu mã giảm giá.';
}

export const VOUCHER_ACTIVE_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'true', label: 'Bật' },
  { value: 'false', label: 'Tắt' },
];
