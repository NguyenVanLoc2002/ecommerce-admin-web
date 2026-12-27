import { breadcrumbGroupLabels } from './navigation';

const SEGMENT_LABELS: Record<string, string> = {
  '': 'Trang quản trị',
  products: 'Sản phẩm',
  'product-attributes': 'Thuộc tính',
  new: 'Tạo mới',
  variants: 'Biến thể',
  categories: 'Danh mục',
  brands: 'Thương hiệu',
  inventory: 'Tồn kho',
  warehouses: 'Kho hàng',
  stock: 'Tồn kho',
  reservations: 'Giữ tồn',
  orders: 'Đơn hàng',
  payments: 'Thanh toán',
  finance: 'Tài chính',
  transactions: 'Giao dịch theo chỉ số',
  'refund-cases': 'Hoàn ngoài đổi trả',
  integrations: 'Tích hợp',
  'shipping-providers': 'Đối tác vận chuyển',
  'payment-providers': 'Đối tác thanh toán',
  shipments: 'Vận đơn',
  'shipping-exceptions': 'Ngoại lệ vận đơn',
  sla: 'Cấu hình SLA',
  invoices: 'Hóa đơn',
  promotions: 'Khuyến mãi',
  vouchers: 'Voucher',
  usages: 'Lịch sử sử dụng',
  reviews: 'Đánh giá',
  customers: 'Khách hàng',
  segments: 'Phân nhóm khách hàng',
  users: 'Nhân viên',
  'audit-log': 'Nhật ký thao tác',
  momo: 'MoMo',
  paypal: 'PayPal',
  edit: 'Chỉnh sửa',
  returns: 'Đổi trả',
  'product-badges': 'Nhãn sản phẩm',
  'size-guides': 'Bảng kích cỡ',
  'tax-configuration': 'Cấu hình VAT',
  'delivery-rules': 'Tuyến dự kiến giao hàng',
  'shipping-calendars': 'Lịch vận hành',
  'free-shipping': 'Miễn phí vận chuyển',
  'shipping-policy': 'Chính sách vận chuyển',
};

export interface Crumb {
  label: string;
  path?: string;
  isCurrent: boolean;
}

const UUID_SEGMENT_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isOpaqueIdSegment(segment: string) {
  return /^\d+$/.test(segment) || UUID_SEGMENT_PATTERN.test(segment) || segment === ':id';
}

export function buildCrumbs(pathname: string, labels: Record<string, string> = {}): Crumb[] {
  if (pathname === '/') {
    return [{ label: 'Trang quản trị', path: '/', isCurrent: true }];
  }

  const segments = pathname.split('/').filter(Boolean);
  const crumbs: Crumb[] = [{ label: 'Trang quản trị', path: '/', isCurrent: false }];
  const sectionLabel = breadcrumbGroupLabels[segments[0] ?? ''];

  if (sectionLabel) {
    crumbs.push({ label: sectionLabel, isCurrent: false });
  }

  segments.forEach((segment, index) => {
    // The inventory parent and stock leaf have the same label. The existing
    // section heading still gives this screen its place in the navigation.
    if (index === 0 && segment === 'inventory' && segments[1] === 'stock') return;
    const path = '/' + segments.slice(0, index + 1).join('/');
    const overrideLabel = labels[path];
    const label = overrideLabel
      ?? (isOpaqueIdSegment(segment) ? 'Đang tải…' : (SEGMENT_LABELS[segment] ?? segment));
    crumbs.push({ label, path, isCurrent: index === segments.length - 1 });
  });

  return crumbs;
}
