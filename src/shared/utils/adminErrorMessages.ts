import { isAxiosError } from 'axios';
import { AppError } from '@/shared/types/api.types';

const errorMessages = new Map([
  ['BAD_REQUEST', 'Yêu cầu chưa hợp lệ. Kiểm tra lại thông tin đã nhập.'],
  ['VALIDATION_ERROR', 'Dữ liệu chưa hợp lệ. Kiểm tra lại các trường đã nhập.'],
  ['UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục.'],
  ['FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.'],
  ['FORBIDDEN:Cannot remove the last active SUPER_ADMIN', 'Phải có ít nhất một quản trị viên cấp cao đang hoạt động.'],
  ['FORBIDDEN:You cannot change your own roles or status', 'Bạn không thể tự đổi vai trò hoặc trạng thái tài khoản của mình.'],
  ['FORBIDDEN:You cannot delete your own account', 'Bạn không thể xóa tài khoản của mình.'],
  ['NOT_FOUND', 'Không tìm thấy dữ liệu được yêu cầu.'],
  ['CONFLICT', 'Dữ liệu hiện tại không cho phép thao tác này. Hãy tải lại để kiểm tra.'],
  ['CONCURRENT_MODIFICATION', 'Dữ liệu đã thay đổi. Hãy tải lại trước khi tiếp tục.'],
  ['INTERNAL_SERVER_ERROR', 'Hệ thống gặp lỗi. Vui lòng thử lại sau.'],
  ['USER_NOT_FOUND', 'Không tìm thấy tài khoản nhân viên.'],
  ['CUSTOMER_NOT_FOUND', 'Không tìm thấy khách hàng.'],
  ['ACCOUNT_DISABLED', 'Tài khoản đã bị vô hiệu hóa.'],
  ['ACCOUNT_ALREADY_EXISTS', 'Địa chỉ email này đã có tài khoản.'],
  ['EMAIL_ALREADY_EXISTS', 'Địa chỉ email đã được sử dụng.'],
  ['PHONE_ALREADY_EXISTS', 'Số điện thoại đã được sử dụng.'],
  ['BRAND_NOT_FOUND', 'Không tìm thấy thương hiệu.'],
  ['CATEGORY_NOT_FOUND', 'Không tìm thấy danh mục sản phẩm.'],
  ['SLUG_ALREADY_EXISTS', 'Đường dẫn định danh đã được sử dụng.'],
  ['PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.'],
  ['PRODUCT_MEDIA_NOT_FOUND', 'Không tìm thấy ảnh hoặc video của sản phẩm.'],
  ['PRODUCT_BADGE_CODE_ALREADY_EXISTS', 'Mã nhãn sản phẩm đã được sử dụng.'],
  ['PRODUCT_ATTRIBUTE_NOT_FOUND', 'Không tìm thấy thuộc tính sản phẩm.'],
  ['PRODUCT_ATTRIBUTE_VALUE_NOT_FOUND', 'Không tìm thấy giá trị thuộc tính.'],
  ['PRODUCT_ATTRIBUTE_CODE_ALREADY_EXISTS', 'Mã thuộc tính đã được sử dụng.'],
  ['PRODUCT_ATTRIBUTE_VALUE_ALREADY_EXISTS', 'Giá trị thuộc tính đã tồn tại.'],
  ['PRODUCT_ATTRIBUTE_VALUE_IN_USE', 'Giá trị thuộc tính đang được sử dụng.'],
  ['PRODUCT_VARIANT_NOT_FOUND', 'Không tìm thấy biến thể sản phẩm.'],
  ['PRODUCT_VARIANT_INACTIVE', 'Biến thể đã ngừng hoạt động.'],
  ['SKU_ALREADY_EXISTS', 'SKU đã được sử dụng.'],
  ['BARCODE_ALREADY_EXISTS', 'Mã vạch đã được sử dụng.'],
  ['VARIANT_INVALID_PRICE', 'Giá của biến thể chưa hợp lệ.'],
  ['VARIANT_INVALID_WEIGHT', 'Khối lượng của biến thể chưa hợp lệ.'],
  ['VARIANT_ATTRIBUTE_INVALID', 'Thuộc tính của biến thể chưa hợp lệ.'],
  ['VARIANT_COMBINATION_DUPLICATE', 'Đã có biến thể sử dụng tổ hợp thuộc tính này.'],
  ['WAREHOUSE_NOT_FOUND', 'Không tìm thấy kho hàng.'],
  ['INVENTORY_NOT_FOUND', 'Không tìm thấy bản ghi tồn kho.'],
  ['INVENTORY_NOT_ENOUGH', 'Số lượng tồn kho không đủ.'],
  ['VARIANT_OUT_OF_STOCK', 'Biến thể này đã hết hàng.'],
  ['STOCK_RESERVATION_FAILED', 'Không giữ hàng được. Hãy kiểm tra lại tồn kho.'],
  ['ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.'],
  ['ORDER_STATUS_INVALID', 'Trạng thái đơn hàng hiện tại không cho phép thao tác này.'],
  ['ORDER_CANNOT_CANCEL', 'Đơn hàng không còn đủ điều kiện hủy.'],
  ['PAYMENT_NOT_FOUND', 'Không tìm thấy khoản thanh toán.'],
  ['PAYMENT_FAILED', 'Thanh toán thất bại.'],
  ['PAYMENT_REFUND_NOT_FOUND', 'Không tìm thấy giao dịch hoàn tiền.'],
  ['PAYMENT_REFUND_AMOUNT_EXCEEDED', 'Số tiền hoàn vượt quá hạn mức.'],
  ['PAYMENT_REFUND_INVALID_STATUS', 'Trạng thái hiện tại không cho phép hoàn tiền.'],
  ['SHIPMENT_NOT_FOUND', 'Không tìm thấy vận đơn.'],
  ['CARRIER_NOT_FOUND', 'Không tìm thấy hãng vận chuyển.'],
  ['INVOICE_NOT_FOUND', 'Không tìm thấy hóa đơn.'],
  ['INVOICE_ALREADY_EXISTS', 'Đơn hàng đã có hóa đơn.'],
  ['REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá.'],
  ['REVIEW_ALREADY_MODERATED', 'Đánh giá này đã được kiểm duyệt.'],
  ['RETURN_NOT_FOUND', 'Không tìm thấy hồ sơ đổi trả.'],
  ['VOUCHER_NOT_FOUND', 'Không tìm thấy mã giảm giá.'],
  ['VOUCHER_CODE_ALREADY_EXISTS', 'Mã giảm giá đã được sử dụng.'],
  ['PROMOTION_NOT_FOUND', 'Không tìm thấy chương trình khuyến mãi.'],
  ['STORAGE_OBJECT_NOT_FOUND', 'Không tìm thấy tệp đã tải lên.'],
  ['STORAGE_ASSET_NOT_VERIFIED', 'Tệp tải lên chưa được xác minh.'],
  ['STORAGE_METADATA_MISMATCH', 'Tệp tải lên không khớp thông tin đã khai báo.'],
  ['STORAGE_OPERATION_FAILED', 'Không xử lý được tệp tải lên.'],
  ['STORAGE_CONFIGURATION_INVALID', 'Cấu hình lưu trữ tệp chưa hợp lệ.'],
]);

export function getAdminErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppError) {
    return errorMessages.get(`${error.code}:${error.message}`) ?? errorMessages.get(error.code) ?? fallback;
  }
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return 'Yêu cầu hết thời gian chờ. Hãy kiểm tra kết quả trước khi thử lại.';
    }
    if (error.code === 'ERR_NETWORK') return 'Không kết nối được với máy chủ. Kiểm tra kết nối rồi thử lại.';
  }
  return fallback;
}

export function getAdminFieldErrorMessage(
  message: string | undefined,
  fallback = 'Giá trị này chưa hợp lệ. Vui lòng kiểm tra lại.',
): string {
  if (!message) return fallback;
  const text = message.trim();
  if (/^(?:must not be (?:blank|empty|null)|is required|required)\.?$/i.test(text)) {
    return 'Vui lòng điền thông tin này.';
  }
  if (/^(?:must be a well-formed email address|invalid email)\.?$/i.test(text)) {
    return 'Địa chỉ email chưa đúng định dạng.';
  }
  const length = /^size must be between (\d+) and (\d+)$/i.exec(text);
  if (length) {
    return Number(length[1]) === 0
      ? `Độ dài không được quá ${length[2]}.`
      : `Độ dài phải từ ${length[1]} đến ${length[2]}.`;
  }
  const bound = /^must be (greater|less) than( or equal to)? (-?[\d.]+)$/i.exec(text);
  if (bound) {
    const comparison = bound[1].toLowerCase() === 'greater' ? 'lớn hơn' : 'nhỏ hơn';
    return `Giá trị phải ${comparison}${bound[2] ? ' hoặc bằng' : ''} ${bound[3]}.`;
  }
  return fallback;
}
