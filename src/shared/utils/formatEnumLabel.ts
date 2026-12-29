const enumLabels = new Map([
  ['ADMIN', 'Quản trị viên'],
  ['SUPER_ADMIN', 'Quản trị viên cấp cao'],
  ['STAFF', 'Nhân viên'],
  ['CUSTOMER', 'Khách hàng'],
  ['GLOBAL', 'Toàn hệ thống'],
  ['WAREHOUSE', 'Theo kho'],
  ['ACTIVE', 'Đang hoạt động'],
  ['INACTIVE', 'Ngừng hoạt động'],
  ['LOCKED', 'Đã khóa'],
  ['MANUAL', 'Thủ công'],
  ['MOCK', 'Giả lập'],
  ['AHAMOVE', 'AhaMove'],
  ['MANUAL_ADJUSTMENT', 'Điều chỉnh điểm thủ công'],
  ['GHN', 'GHN'],
  ['GHTK', 'GHTK'],
]);

export function formatEnumLabel(value: string | null | undefined, fallback = 'Chưa xác định') {
  return value ? enumLabels.get(value) ?? fallback : fallback;
}
