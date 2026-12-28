import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import type { AppError } from '@/shared/types/api.types';

export const PHASE3_ADMIN_ERROR_MESSAGES: Record<string, string> = {
  IDEMPOTENCY_KEY_REQUIRED:
    'Thiếu mã định danh yêu cầu. Vui lòng thử lại.',
  IDEMPOTENCY_KEY_TOO_LONG:
    'Mã định danh yêu cầu không hợp lệ.',
  IDEMPOTENCY_KEY_CONFLICT:
    'Yêu cầu bị trùng với dữ liệu khác. Vui lòng tải lại và thử lại.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS:
    'Yêu cầu đang được xử lý. Vui lòng chờ trong giây lát.',
  IDEMPOTENCY_REPLAY_NOT_AVAILABLE:
    'Yêu cầu trước đó không thể khôi phục. Vui lòng thao tác lại.',
  ORDER_STATUS_INVALID:
    'Trạng thái đơn hàng đã thay đổi hoặc thao tác không còn hợp lệ.',
  PAYMENT_ALREADY_PROCESSED:
    'Thanh toán đã được xử lý trước đó.',
  CONCURRENT_MODIFICATION: 'Dữ liệu đã được thay đổi bởi thao tác khác. Vui lòng tải lại.',
  CONFLICT:
    'Dữ liệu đã được thay đổi bởi thao tác khác. Vui lòng tải lại.',
  OPTIMISTIC_LOCK_CONFLICT:
    'Dữ liệu đã được thay đổi bởi thao tác khác. Vui lòng tải lại.',
  SHIPMENT_ALREADY_EXISTS:
    'Đơn hàng này đã có vận đơn. Vui lòng tải lại dữ liệu.',
  SHIPMENT_STATUS_INVALID:
    'Không thể chuyển sang trạng thái vận đơn này. Hãy tải lại và kiểm tra trạng thái hiện tại.',
  INVOICE_STATUS_INVALID:
    'Hóa đơn không còn đủ điều kiện cho thao tác này. Hãy tải lại và kiểm tra trạng thái.',
  PAYMENT_CONFIG_DISABLED:
    'Đối tác thanh toán đang tắt. Hãy kiểm tra cấu hình đối tác.',
  PAYMENT_CURRENCY_UNSUPPORTED:
    'Đối tác không hỗ trợ loại tiền tệ này.',
  CARRIER_NOT_FOUND:
    'Không còn tìm thấy hãng vận chuyển. Hãy tải lại rồi thử lại.',
  CARRIER_CONFIG_MISSING:
    'Hãng vận chuyển chưa đủ cấu hình. Hãy bổ sung trong phần cấu hình hãng.',
  CARRIER_CONFIG_DISABLED:
    'Cấu hình hãng vận chuyển đang tắt. Hãy bật lại trước khi thao tác với vận đơn qua hãng.',
  CARRIER_REQUEST_FAILED:
    'Hãng vận chuyển đã từ chối yêu cầu. Hãy kiểm tra cấu hình hãng trước khi thử lại.',
  PAYMENT_CONFIG_MISSING:
    'Đối tác thanh toán chưa đủ cấu hình. Hãy bổ sung thông tin bắt buộc hoặc tắt đối tác trước khi lưu.',
  CARRIER_PROVIDER_STATUS_UNKNOWN:
    'Hãng trả về trạng thái chưa được hỗ trợ. Hãy tải lại vận đơn để xem trạng thái gốc của hãng.',
  CARRIER_PROVIDER_NOT_SUPPORTED:
    'Môi trường hiện tại không hỗ trợ hãng vận chuyển này.',
};

const CONCURRENCY_ERROR_CODES = new Set([
  'CONFLICT',
  'OPTIMISTIC_LOCK_CONFLICT',
  'CONCURRENT_MODIFICATION',
]);

export function getPhase3AdminErrorMessage(error: AppError, fallbackMessage: string) {
  return getWave3AdminErrorMessage(error, getAdminErrorMessage(error, fallbackMessage));
}

// Wave 3's dialogs and toasts should not expose untranslated server messages.
export function getWave3AdminErrorMessage(error: AppError, fallbackMessage: string) {
  if (error.code === 'FORBIDDEN') return 'Bạn không có quyền thực hiện thao tác này.';
  if (error.code === 'ORDER_CANNOT_CANCEL') return 'Đơn không còn đủ điều kiện hủy. Hãy tải lại để kiểm tra trạng thái hiện tại.';
  return Object.prototype.hasOwnProperty.call(PHASE3_ADMIN_ERROR_MESSAGES, error.code)
    ? PHASE3_ADMIN_ERROR_MESSAGES[error.code] : fallbackMessage;
}

export function isConcurrencyErrorCode(code?: string) {
  return code !== undefined && CONCURRENCY_ERROR_CODES.has(code);
}
