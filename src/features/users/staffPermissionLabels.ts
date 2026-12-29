import type { PermissionDecision } from './types/staffPermission.types';

interface PermissionCopy {
  group: string;
  label: string;
  description?: string;
}

const permissionCopy: Record<string, PermissionCopy> = {
  'audit.read': {
    group: 'Quản trị',
    label: 'Xem nhật ký thao tác',
    description: 'Xem danh sách và chi tiết các thao tác hệ thống đã ghi lại.',
  },
  'staff.accounts.read': {
    group: 'Quản trị',
    label: 'Xem tài khoản nhân viên',
    description: 'Xem danh sách và hồ sơ tài khoản nhân viên.',
  },
  'staff.accounts.write': {
    group: 'Quản trị',
    label: 'Quản lý tài khoản nhân viên',
    description: 'Tạo, cập nhật, xóa tài khoản và thực hiện các thay đổi vai trò được phép.',
  },
  'notification.write': {
    group: 'Quản trị',
    label: 'Gửi thông báo hàng loạt',
    description: 'Gửi thông báo cho các khách hàng được chọn hoặc toàn bộ khách hàng khi không chỉ định danh sách.',
  },
  'brand.read': {
    group: 'Danh mục hàng hóa',
    label: 'Xem thương hiệu',
    description: 'Xem danh sách và chi tiết thương hiệu.',
  },
  'brand.write': {
    group: 'Danh mục hàng hóa',
    label: 'Quản lý thương hiệu',
    description: 'Tạo, chỉnh sửa và xóa thương hiệu.',
  },
  'category.read': {
    group: 'Danh mục hàng hóa',
    label: 'Xem danh mục sản phẩm',
    description: 'Xem danh sách và chi tiết danh mục.',
  },
  'category.write': {
    group: 'Danh mục hàng hóa',
    label: 'Quản lý danh mục sản phẩm',
    description: 'Tạo, chỉnh sửa và xóa danh mục.',
  },
  'catalog.upload.write': {
    group: 'Danh mục hàng hóa',
    label: 'Tải lên và xác minh ảnh danh mục, logo',
    description: 'Khởi tạo và xác minh tệp tải lên, gồm ảnh danh mục, logo thương hiệu và logo hãng vận chuyển. Một số mục đích còn cần quyền bổ sung.',
  },
  'catalog.upload.product': {
    group: 'Danh mục hàng hóa',
    label: 'Cho phép tải ảnh sản phẩm và ảnh đại diện khách hàng',
    description: 'Cấp quyền theo mục đích tệp ảnh sản phẩm hoặc ảnh đại diện khách hàng, đi cùng quyền tải lên.',
  },
  'product.read': {
    group: 'Danh mục hàng hóa',
    label: 'Xem sản phẩm và biến thể',
    description: 'Xem danh sách, chi tiết, biến thể và thông tin chính sách sản phẩm.',
  },
  'product.write': {
    group: 'Danh mục hàng hóa',
    label: 'Quản lý sản phẩm, biến thể và ảnh, video',
    description: 'Tạo, cập nhật, xóa · chỉnh sửa nhanh và đặt lại chính sách sản phẩm.',
  },
  'product.reindex': {
    group: 'Danh mục hàng hóa',
    label: 'Tạo lại chỉ mục tìm kiếm sản phẩm',
    description: 'Cập nhật chỉ mục dùng để tìm kiếm sản phẩm.',
  },
  'product.attribute.read': {
    group: 'Danh mục hàng hóa',
    label: 'Xem thuộc tính sản phẩm',
    description: 'Xem thuộc tính và giá trị thuộc tính.',
  },
  'product.attribute.write': {
    group: 'Danh mục hàng hóa',
    label: 'Quản lý thuộc tính sản phẩm',
    description: 'Tạo, cập nhật, xóa thuộc tính và các giá trị của chúng.',
  },
  'product.badge.read': {
    group: 'Danh mục hàng hóa',
    label: 'Xem nhãn sản phẩm',
    description: 'Xem các nhãn và danh sách sản phẩm được gán nhãn.',
  },
  'product.badge.write': {
    group: 'Danh mục hàng hóa',
    label: 'Quản lý và gán nhãn sản phẩm',
    description: 'Tạo, sửa nhãn, gán nhãn và gỡ nhãn khỏi sản phẩm.',
  },
  'size.guide.read': {
    group: 'Danh mục hàng hóa',
    label: 'Xem bảng kích cỡ',
    description: 'Xem bảng kích cỡ và các mục đã được gán bảng.',
  },
  'size.guide.write': {
    group: 'Danh mục hàng hóa',
    label: 'Quản lý và gán bảng kích cỡ',
    description: 'Tạo, sửa, sao chép, gán và gỡ gán bảng kích cỡ.',
  },
  'customer.read': {
    group: 'Khách hàng',
    label: 'Xem khách hàng và số liệu khách hàng',
    description: 'Xem hồ sơ, tổng quan, phân nhóm, mua lại và sử dụng ưu đãi.',
  },
  'customer.address.read': {
    group: 'Khách hàng',
    label: 'Xem địa chỉ khách hàng',
    description: 'Tra cứu địa chỉ đã lưu của khách hàng.',
  },
  'customer.write': {
    group: 'Khách hàng',
    label: 'Quản lý hồ sơ và trạng thái khách hàng',
    description: 'Cập nhật thông tin, thay đổi trạng thái hoặc xóa hồ sơ theo quy trình.',
  },
  'review.read': {
    group: 'Khách hàng',
    label: 'Xem đánh giá và ảnh đánh giá',
    description: 'Xem hàng chờ duyệt, nội dung đánh giá và tệp liên quan.',
  },
  'review.write': {
    group: 'Khách hàng',
    label: 'Duyệt hoặc từ chối đánh giá',
    description: 'Ghi nhận kết quả kiểm duyệt đánh giá.',
  },
  'review.write.restricted': {
    group: 'Khách hàng',
    label: 'Xóa đánh giá',
    description: 'Xóa đánh giá qua thao tác quản trị dành riêng.',
  },
  'loyalty.assignment.manage': {
    group: 'Tích điểm và đổi quà',
    label: 'Phân công xử lý lượt đổi quà',
    description: 'Chọn hoặc thay đổi người phụ trách lượt đổi quà.',
  },
  'loyalty.preparation.write': {
    group: 'Tích điểm và đổi quà',
    label: 'Cập nhật tiến độ chuẩn bị quà',
    description: 'Ghi nhận trạng thái chuẩn bị quà theo lượt đổi.',
  },
  'loyalty.report.read': {
    group: 'Tích điểm và đổi quà',
    label: 'Xem báo cáo tích điểm và đổi quà',
    description: 'Truy cập báo cáo vận hành, lượt đổi quà và đối chiếu điểm theo kỳ.',
  },
  'inventory.read': {
    group: 'Kho và tồn kho',
    label: 'Xem tồn kho và biến động tồn kho',
    description: 'Tra cứu theo kho, sản phẩm hoặc biến thể và xem lịch sử biến động.',
  },
  'inventory.export': {
    group: 'Kho và tồn kho',
    label: 'Xuất dữ liệu tồn kho',
    description: 'Tải dữ liệu tồn kho trong phạm vi được cấp.',
  },
  'inventory.reservations': {
    group: 'Kho và tồn kho',
    label: 'Xem hàng đang giữ chỗ',
    description: 'Xem danh sách và chi tiết giữ hàng trong phạm vi kho được phép.',
  },
  'inventory.write': {
    group: 'Kho và tồn kho',
    label: 'Điều chỉnh, giữ, giải phóng và kiểm kê tồn kho',
    description: 'Thay đổi số lượng tồn, giữ hàng, giải phóng hàng giữ và xử lý lô kiểm kê.',
  },
  'warehouse.read': {
    group: 'Kho và tồn kho',
    label: 'Xem kho hàng',
    description: 'Xem danh sách và chi tiết kho.',
  },
  'warehouse.write': {
    group: 'Kho và tồn kho',
    label: 'Quản lý kho hàng',
    description: 'Tạo, chỉnh sửa và xóa kho hàng.',
  },
  'warehouse.assignments.manage': {
    group: 'Kho và tồn kho',
    label: 'Phân công quyền truy cập theo kho',
    description: 'Xem và thiết lập kho mà tài khoản có thể phụ trách hoặc truy cập.',
  },
  'order.read': {
    group: 'Đơn hàng và đổi trả',
    label: 'Xem đơn hàng',
    description: 'Xem danh sách, chi tiết và thông tin yêu cầu hủy đơn.',
  },
  'order.write': {
    group: 'Đơn hàng và đổi trả',
    label: 'Xác nhận và cập nhật tiến độ đơn hàng',
    description: 'Xác nhận đơn, chuyển sang xử lý, ghi nhận đã giao và hoàn tất đơn.',
  },
  'order.write.restricted': {
    group: 'Đơn hàng và đổi trả',
    label: 'Hủy đơn hàng và đối soát việc hủy',
    description: 'Khởi tạo yêu cầu hủy và đối soát kết quả hủy.',
  },
  'return.read': {
    group: 'Đơn hàng và đổi trả',
    label: 'Xem hồ sơ đổi trả',
    description: 'Xem danh sách, nội dung hồ sơ, hoạt động và chứng từ liên quan.',
  },
  'return.write': {
    group: 'Đơn hàng và đổi trả',
    label: 'Xử lý hồ sơ đổi trả',
    description: 'Duyệt hoặc từ chối, tiếp nhận và kiểm tra hàng, xử lý hàng thay thế, chứng từ và hoàn tiền trong hồ sơ.',
  },
  'order.tax.read': {
    group: 'Thuế và hóa đơn',
    label: 'Xem cấu hình VAT và thuế đơn hàng',
    description: 'Xem loại thuế, thuế suất, gán thuế, lịch sử và số liệu thuế dự kiến hoặc đã chốt.',
  },
  'order.tax.write': {
    group: 'Thuế và hóa đơn',
    label: 'Cấu hình VAT và gán thuế cho sản phẩm',
    description: 'Tạo, cập nhật loại thuế, đặt lịch áp dụng thuế suất và gán thuế.',
  },
  'invoice.read': {
    group: 'Thuế và hóa đơn',
    label: 'Xem hóa đơn',
    description: 'Tra cứu hóa đơn theo danh sách, mã hoặc đơn hàng.',
  },
  'invoice.write': {
    group: 'Thuế và hóa đơn',
    label: 'Tạo và cập nhật trạng thái hóa đơn',
    description: 'Tạo hóa đơn cho đơn hàng và cập nhật trạng thái.',
  },
  'invoice.tax.read': {
    group: 'Thuế và hóa đơn',
    label: 'Xem và xuất dữ liệu hóa đơn thuế',
    description: 'Xem dữ liệu chuẩn bị hóa đơn thuế và xuất tệp CSV.',
  },
  'invoice.tax.write': {
    group: 'Thuế và hóa đơn',
    label: 'Ghi nhận hóa đơn thuế đã phát hành',
    description: 'Ghi nhận chứng từ phát hành từ hệ thống bên ngoài.',
  },
  'payment.read': {
    group: 'Thanh toán và tài chính',
    label: 'Xem thanh toán, giao dịch và cấu hình đối tác',
    description: 'Xem khoản thanh toán, lịch sử giao dịch, hoàn tiền, thông báo đối tác và cấu hình MoMo/PayPal.',
  },
  'payment.write': {
    group: 'Thanh toán và tài chính',
    label: 'Xác nhận đã thu COD và cập nhật cấu hình thanh toán',
    description: 'Xác nhận đã thu tiền khi giao hàng, cập nhật cấu hình MoMo và PayPal.',
  },
  'payment.write.restricted': {
    group: 'Thanh toán và tài chính',
    label: 'Khởi tạo và xác nhận hoàn tiền giao dịch',
    description: 'Tạo yêu cầu hoàn tiền và xác nhận hoàn tất giao dịch hoàn tiền.',
  },
  'finance.read': {
    group: 'Thanh toán và tài chính',
    label: 'Xem báo cáo tài chính và chi tiết giao dịch',
    description: 'Xem tổng quan các khoản thu, hoàn tiền, chờ xử lý và giao dịch theo chỉ số.',
  },
  'payment.refund.cases.read': {
    group: 'Hoàn tiền ngoài quy trình đổi trả',
    label: 'Xem yêu cầu hoàn tiền ngoài quy trình đổi trả',
    description: 'Xem danh sách, chi tiết, lịch sử và kiểm tra điều kiện tạo yêu cầu.',
  },
  'payment.refund.cases.request': {
    group: 'Hoàn tiền ngoài quy trình đổi trả',
    label: 'Tạo hoặc hủy yêu cầu hoàn tiền ngoài quy trình đổi trả',
    description: 'Lập yêu cầu mới và hủy yêu cầu khi điều kiện nghiệp vụ cho phép.',
  },
  'payment.refund.cases.approve': {
    group: 'Hoàn tiền ngoài quy trình đổi trả',
    label: 'Duyệt hoặc từ chối yêu cầu hoàn tiền ngoài quy trình đổi trả',
    description: 'Ra quyết định duyệt hoặc từ chối yêu cầu.',
  },
  'payment.refund.cases.execute': {
    group: 'Hoàn tiền ngoài quy trình đổi trả',
    label: 'Xử lý và ghi chứng từ hoàn tiền ngoài quy trình đổi trả',
    description: 'Bắt đầu xử lý thủ công, ghi chứng từ và ghi nhận kết quả chưa xác định.',
  },
  'payment.refund.cases.verify': {
    group: 'Hoàn tiền ngoài quy trình đổi trả',
    label: 'Đối soát và xác nhận hoàn tiền ngoài quy trình đổi trả',
    description: 'Xác minh chứng từ, xác nhận kết quả hoàn tiền hoặc xác minh không ghi nợ và giải phóng khoản đã giữ.',
  },
  'shipment.read': {
    group: 'Vận đơn',
    label: 'Xem vận đơn',
    description: 'Xem danh sách, chi tiết hoặc vận đơn của đơn hàng.',
  },
  'shipment.write': {
    group: 'Vận đơn',
    label: 'Tạo, cập nhật và đồng bộ vận đơn',
    description: 'Tạo vận đơn, chỉnh sửa, cập nhật trạng thái và đồng bộ theo dõi từ hãng.',
  },
  'shipment.write.restricted': {
    group: 'Vận đơn',
    label: 'Đối soát đặt vận đơn và hủy vận đơn với hãng',
    description: 'Kiểm tra lại kết quả đặt vận đơn và yêu cầu hủy tại hãng vận chuyển.',
  },
  'shipment.carrier.override': {
    group: 'Vận đơn',
    label: 'Chọn hãng vận chuyển khác với lúc đặt hàng',
    description: 'Chọn hãng hoặc phương án vận chuyển khác, theo điều kiện và lý do của quy trình.',
  },
  'shipment.exceptions.read': {
    group: 'Vận đơn cần xử lý',
    label: 'Xem vận đơn cần xử lý',
    description: 'Xem danh sách, chi tiết và lịch sử ngoại lệ theo phạm vi được phép.',
  },
  'shipment.exceptions.manage': {
    group: 'Vận đơn cần xử lý',
    label: 'Phân công, bắt đầu xử lý và mở lại ngoại lệ vận đơn',
    description: 'Phân công, bắt đầu xử lý và mở lại hồ sơ đang bàn giao khi đủ điều kiện.',
  },
  'shipment.exceptions.close': {
    group: 'Vận đơn cần xử lý',
    label: 'Bàn giao hoặc đóng ngoại lệ vận đơn',
    description: 'Chuyển hồ sơ sang trạng thái bàn giao, hoặc đóng khi nguyên nhân đã được xử lý.',
  },
  'carrier.read': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Xem đối tác và cấu hình vận chuyển',
    description: 'Xem hãng, cấu hình kết nối và thông tin nhận thông báo từ đối tác.',
  },
  'carrier.write': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Quản lý và kiểm tra kết nối đối tác vận chuyển',
    description: 'Tạo, sửa, bật/tắt đối tác, cập nhật cấu hình và thực hiện kiểm tra kết nối.',
  },
  'shipping.calendar.read': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Xem lịch xử lý và giao hàng',
    description: 'Xem lịch, chi tiết và lịch sử cấu hình.',
  },
  'shipping.calendar.write': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Cấu hình lịch xử lý và giao hàng',
    description: 'Tạo, sửa và xem trước lịch xử lý hoặc giao hàng.',
  },
  'shipping.estimate.read': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Xem quy tắc dự kiến thời gian giao hàng',
    description: 'Xem tuyến, quy tắc dự kiến, lịch liên quan và lịch sử.',
  },
  'shipping.estimate.write': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Cấu hình quy tắc dự kiến thời gian giao hàng',
    description: 'Tạo, sửa và xem trước thời gian giao hàng theo tuyến.',
  },
  'shipping.free.read': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Xem điều kiện miễn phí vận chuyển',
    description: 'Xem trạng thái và ngưỡng miễn phí vận chuyển.',
  },
  'shipping.free.write': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Cập nhật điều kiện miễn phí vận chuyển',
    description: 'Bật/tắt hoặc chỉnh ngưỡng miễn phí vận chuyển.',
  },
  'shipping.policy.read': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Xem chính sách vận chuyển',
    description: 'Xem danh sách, nội dung, lịch sử và phạm vi được phép.',
  },
  'shipping.policy.write': {
    group: 'Đối tác và chính sách vận chuyển',
    label: 'Quản lý và công bố chính sách vận chuyển',
    description: 'Tạo, sửa, công bố và lưu trữ chính sách.',
  },
  'promotion.read': {
    group: 'Tiếp thị',
    label: 'Xem chương trình khuyến mãi',
    description: 'Xem danh sách, chi tiết và quy tắc áp dụng.',
  },
  'promotion.write': {
    group: 'Tiếp thị',
    label: 'Quản lý chương trình và quy tắc khuyến mãi',
    description: 'Tạo, sửa, xóa, thêm hoặc gỡ quy tắc và quản lý việc cấp, thu hồi ưu đãi liên quan.',
  },
  'voucher.read': {
    group: 'Tiếp thị',
    label: 'Xem mã giảm giá và lịch sử sử dụng',
    description: 'Tra cứu mã, chi tiết và các lượt sử dụng.',
  },
  'voucher.write': {
    group: 'Tiếp thị',
    label: 'Quản lý mã giảm giá',
    description: 'Tạo, cập nhật và xóa mã giảm giá.',
  },
};

const unknownPermission: PermissionCopy = {
  group: 'Quyền khác',
  label: 'Quyền chưa có tên tiếng Việt',
};

export function staffPermissionCopy(code: string): PermissionCopy {
  return Object.prototype.hasOwnProperty.call(permissionCopy, code)
    ? permissionCopy[code]
    : unknownPermission;
}

const sourceLabels: Record<PermissionDecision['source'], string> = {
  INACTIVE: 'Tài khoản ngừng hoạt động',
  OUTSIDE_SCOPE: 'Ngoài phạm vi',
  ROLE_LIMIT: 'Giới hạn vai trò',
  DENY: 'Ghi đè từ chối',
  ALLOW: 'Ghi đè cho phép',
  ROLE: 'Theo vai trò',
  DEFAULT_DENY: 'Từ chối mặc định',
};

export function staffPermissionSourceLabel(source: PermissionDecision['source']) {
  return sourceLabels[source] ?? 'Nguồn quyền chưa xác định';
}

export function normalizePermissionSearch(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
}
