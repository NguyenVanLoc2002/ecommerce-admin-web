import { isAxiosError } from 'axios';
import { AppError } from '@/shared/types/api.types';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { PromotionSummary } from '../types/promotion.types';

export const SCOPE_LABELS = {
  ORDER: 'Đơn hàng',
  PRODUCT: 'Sản phẩm',
  CATEGORY: 'Danh mục',
  BRAND: 'Thương hiệu',
  SHIPPING: 'Phí vận chuyển (chưa hỗ trợ khi thanh toán)',
} as const;

export const RULE_LABELS = {
  MIN_ORDER_AMOUNT: 'Giá trị đơn tối thiểu',
  SPECIFIC_PRODUCTS: 'Sản phẩm cụ thể',
  SPECIFIC_CATEGORIES: 'Danh mục cụ thể',
  SPECIFIC_BRANDS: 'Thương hiệu cụ thể',
  FIRST_ORDER: 'Đơn hàng đầu tiên',
} as const;

export function displayDiscount(type: PromotionSummary['discountType'], value: number) {
  return type === 'PERCENTAGE' ? `${new Intl.NumberFormat('vi-VN').format(value)}%` : formatMoney(value);
}

export function utcTimestamp(value: string) {
  return Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
}

export function promotionSchedule(promotion: PromotionSummary, now = Date.now()) {
  if (promotion.isDeleted || !promotion.active) return null;
  const from = utcTimestamp(promotion.startDate);
  const to = utcTimestamp(promotion.endDate);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  if (now < from) return 'Chưa đến kỳ';
  if (now > to) return 'Hết hạn';
  if (promotion.usageLimit != null && promotion.usageCount >= promotion.usageLimit) return 'Hết lượt';
  return 'Trong kỳ hiệu lực';
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

// The API uses zone-less UTC LocalDateTime. Only the human-facing entry is Vietnam time.
export function wireToVietnamInput(value: string) {
  const timestamp = utcTimestamp(value);
  if (!Number.isFinite(timestamp)) return { date: '', time: '' };
  const local = new Date(timestamp + VN_OFFSET_MS).toISOString();
  const [year, month, day] = local.slice(0, 10).split('-');
  return { date: `${day}/${month}/${year}`, time: local.slice(11, 16) };
}

export function vietnamInputToWire(date: string, time: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim());
  if (!match || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim())) return '';
  const [, day, month, year] = match;
  const local = `${year}-${month}-${day}T${time.trim()}`;
  const timestamp = Date.parse(`${local}Z`);
  if (!Number.isFinite(timestamp) || !new Date(timestamp).toISOString().startsWith(local)) return '';
  return new Date(timestamp - VN_OFFSET_MS).toISOString().slice(0, 16);
}

export function promotionWriteFailure(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  const code = error instanceof AppError ? error.code : undefined;
  if (status === 403 || code === 'FORBIDDEN' || code === 'ACCESS_DENIED') {
    return { message: 'Bạn không còn quyền thực hiện thao tác này.', blocked: true };
  }
  if (status === 404 || code === 'PROMOTION_NOT_FOUND' || code === 'PROMOTION_RULE_NOT_FOUND') {
    return { message: 'Bản ghi không còn khả dụng. Tải lại dữ liệu trước khi tiếp tục.', blocked: true };
  }
  if (status === 409 || code === 'CONFLICT' || code === 'CONCURRENT_MODIFICATION') {
    return { message: 'Dữ liệu vừa thay đổi. Tải lại bản ghi và xem lại trước khi gửi yêu cầu mới.', blocked: true };
  }
  if (code === 'VALIDATION_ERROR' || code === 'BAD_REQUEST' || status === 400 || status === 422) {
    return { message: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các trường nhập.', blocked: false };
  }
  return { message: 'Chưa xác định kết quả. Kiểm tra dữ liệu đã lưu trước khi gửi yêu cầu mới.', blocked: true };
}

export const ACTIVE_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'true', label: 'Bật' },
  { value: 'false', label: 'Tắt' },
];
