import { AppError } from '@/shared/types/api.types';
import type { ReturnPolicy } from '@/shared/types/returnPolicy';
import type { ReturnStatus } from '../services/orderReturnService';

export interface ReturnOrderItemSnapshot {
  id: string | number;
  productName: string;
  variantName: string;
  sku: string;
  quantity: number;
  returnPolicySnapshot?: ReturnPolicy;
}

export const returnStatusLabels: Record<ReturnStatus, string> = {
  PENDING_DELIVERY_VERIFICATION: 'Chờ xác minh đã giao',
  REQUESTED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  RECEIVED: 'Đã nhận hàng',
  INSPECTED: 'Đã kiểm hàng',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};

const reasons: Record<string, string> = {
  DEFECTIVE: 'Hàng lỗi',
  WRONG_ITEM: 'Nhận sai hàng',
  MISSING_ITEM: 'Thiếu hàng',
  NOT_AS_DESCRIBED: 'Không đúng mô tả',
  CHANGED_MIND: 'Đổi ý',
};

export function returnReasonLabel(reason: string) {
  return reasons[reason] ?? reason;
}

export function isReturnClosed(status: ReturnStatus) {
  return status === 'COMPLETED' || status === 'REJECTED' || status === 'CANCELLED';
}

export function returnError(error: unknown) {
  if (error instanceof AppError) {
    if (error.code === 'FORBIDDEN') return 'Bạn không còn quyền thực hiện thao tác này.';
    if (error.code.includes('NOT_FOUND')) return 'Không tìm thấy dữ liệu hoặc dữ liệu không còn khả dụng.';
    if (/CONFLICT|MODIFICATION|DECISION_INVALID|QUANTITY_UNAVAILABLE/.test(error.code)) {
      return 'Trạng thái đã thay đổi hoặc thao tác không còn hợp lệ. Hãy tải lại hồ sơ và kiểm tra trước khi thử.';
    }
    if (error.code === 'STORAGE_CONFIGURATION_INVALID') return 'Kho chứng từ không khả dụng ở môi trường này.';
    if (error.code === 'STORAGE_METADATA_MISMATCH') return 'Thông tin hoặc nội dung tệp không đúng định dạng.';
    if (error.fieldErrors?.length) return 'Một số dữ liệu không hợp lệ. Kiểm tra lại nội dung nhập.';
    return error.message;
  }
  return 'Không xác định được kết quả. Hãy tải lại hồ sơ trước khi thử lại.';
}
