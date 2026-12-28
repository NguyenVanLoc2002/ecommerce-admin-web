const entities: Record<string, string> = {
  USER: 'nhân viên',
  CUSTOMER: 'khách hàng',
  ORDER: 'đơn hàng',
  PRODUCT: 'sản phẩm',
  CATEGORY: 'danh mục',
  BRAND: 'thương hiệu',
  PAYMENT: 'thanh toán',
  INVENTORY: 'tồn kho',
  PROMOTION: 'khuyến mãi',
  VOUCHER: 'mã giảm giá',
  SHIPMENT: 'vận đơn',
  INVOICE: 'hóa đơn',
  REVIEW: 'đánh giá',
  WAREHOUSE: 'kho',
  CARRIER: 'nhà vận chuyển',
  STOCK: 'tồn kho',
};
const verbs: Record<string, string> = {
  CREATED: 'Tạo',
  UPDATED: 'Cập nhật',
  PUBLISHED: 'Công bố',
  DELETED: 'Xóa',
  DISABLED: 'Vô hiệu hóa',
  ENABLED: 'Kích hoạt',
  CONFIRMED: 'Xác nhận',
  CANCELLED: 'Hủy',
  COMPLETED: 'Hoàn tất',
  ADJUSTED: 'Điều chỉnh',
  APPLIED: 'Áp dụng',
  RELEASED: 'Hoàn lại',
  STATUS_UPDATED: 'Cập nhật trạng thái',
  STATUS_CHANGED: 'Thay đổi trạng thái',
  GENERATED: 'Phát hành',
  SUBMITTED: 'Gửi',
  APPROVED: 'Duyệt',
  REJECTED: 'Từ chối',
};
const special: Record<string, string> = {
  LOGIN_SUCCESS: 'Đăng nhập thành công',
  LOGIN_FAILURE: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  TOKEN_REFRESH: 'Làm mới phiên',
  PASSWORD_RESET_REQUESTED: 'Yêu cầu đặt lại mật khẩu',
  PASSWORD_RESET_SUCCESS: 'Đặt lại mật khẩu thành công',
  PASSWORD_CHANGE_SUCCESS: 'Đổi mật khẩu thành công',
  USER_REGISTERED: 'Đăng ký tài khoản',
  ORDER_PROCESSING: 'Đơn hàng đang xử lý',
  ORDER_SHIPPED: 'Đã gửi hàng',
  ORDER_DELIVERED: 'Đã giao hàng',
  ORDER_CANCELLATION_REQUESTED: 'Yêu cầu hủy đơn hàng',
  ORDER_CANCELLATION_RECONCILED: 'Đối soát việc hủy đơn hàng',
  CARRIER_CONFIG_UPDATED: 'Cập nhật cấu hình hãng vận chuyển',
  SHIPMENT_CARRIER_OVERRIDDEN: 'Thay đổi hãng vận chuyển của vận đơn',
  SHIPMENT_BOOKING_RECONCILED: 'Đối soát kết quả đặt vận đơn',
  PAYMENT_COD_COMPLETED: 'Đã thu tiền COD',
  PAYMENT_CALLBACK_SUCCESS: 'Thông báo thanh toán thành công',
  PAYMENT_CALLBACK_FAILED: 'Thông báo thanh toán thất bại',
  STAFF_WAREHOUSE_ASSIGNMENT_CHANGED: 'Thay đổi phân công kho',
  STAFF_PERMISSION_OVERRIDE_CHANGED: 'Thay đổi thiết lập quyền của tài khoản',
  STAFF_ROLE_PERMISSION_CHANGED: 'Thay đổi quyền mặc định của vai trò',
};
export function auditLabel(code: string) {
  const [entity, ...rest] = code.split('_');
  const verb = rest.join('_');
  if (Object.prototype.hasOwnProperty.call(special, code)) return special[code];
  return Object.prototype.hasOwnProperty.call(verbs, verb) &&
    Object.prototype.hasOwnProperty.call(entities, entity)
    ? verbs[verb] + ' ' + entities[entity]
    : 'Thao tác chưa có nhãn tiếng Việt';
}
