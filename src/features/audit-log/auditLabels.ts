const entities: Record<string, string> = {
  USER: 'nhân viên',
  ORDER: 'đơn hàng',
  PRODUCT: 'sản phẩm',
  CATEGORY: 'danh mục',
  BRAND: 'thương hiệu',
  PAYMENT: 'thanh toán',
  INVENTORY: 'tồn kho',
  PROMOTION: 'khuyến mãi',
  VOUCHER: 'phiếu giảm giá',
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
  USER_REGISTERED: 'Đăng ký tài khoản',
  ORDER_PROCESSING: 'Đơn hàng đang xử lý',
  ORDER_SHIPPED: 'Đã gửi hàng',
  ORDER_DELIVERED: 'Đã giao hàng',
  PAYMENT_COD_COMPLETED: 'Đã thu tiền COD',
  PAYMENT_CALLBACK_SUCCESS: 'Thông báo thanh toán thành công',
  PAYMENT_CALLBACK_FAILED: 'Thông báo thanh toán thất bại',
  STAFF_WAREHOUSE_ASSIGNMENT_CHANGED: 'Thay đổi phân công kho',
  STAFF_PERMISSION_OVERRIDE_CHANGED: 'Thay đổi ghi đè quyền',
};
export function auditLabel(code: string) {
  const [entity, ...rest] = code.split('_');
  const verb = rest.join('_');
  if (Object.prototype.hasOwnProperty.call(special, code)) return special[code];
  return Object.prototype.hasOwnProperty.call(verbs, verb) &&
    Object.prototype.hasOwnProperty.call(entities, entity)
    ? verbs[verb] + ' ' + entities[entity]
    : code;
}
