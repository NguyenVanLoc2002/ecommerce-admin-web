import type { ElementType } from 'react';
import {
  LayoutDashboard,
  Package,
  SlidersHorizontal,
  Tag,
  Building2,
  ShoppingCart,
  CreditCard,
  Truck,
  AlertTriangle,
  FileText,
  Boxes,
  Warehouse,
  Percent,
  Ticket,
  UsersRound,
  Star,
  PackageCheck,
  Landmark,
  ClipboardList,
  Users,
  Gift,
} from 'lucide-react';
import { isLoyaltyPilotEnabled } from '@/constants/features';
import { routes } from '@/constants/routes';

export interface SidebarNavItem {
  label: string;
  to: string;
  icon: ElementType;
  adminOnly?: boolean;
  requiresReservationAccess?: boolean;
  shippingPolicyRead?: boolean;
  exceptionRead?: boolean;
  refundCaseRead?: boolean;
  financeRead?: boolean;
  marketingRead?: 'promotion' | 'voucher';
  matchPrefixes?: string[];
}

export interface SidebarNavGroup {
  id: string;
  label: string;
  items: SidebarNavItem[];
}

export const dashboardNavItem: SidebarNavItem = {
  label: 'Tổng quan',
  to: routes.dashboard,
  icon: LayoutDashboard,
};

export const sidebarNavGroups: SidebarNavGroup[] = [
  {
    id: 'catalog',
    label: 'Danh mục hàng hóa',
    items: [
      {
        label: 'Sản phẩm',
        to: routes.products.list,
        icon: Package,
        matchPrefixes: [routes.products.list],
      },
      {
        label: 'Thuộc tính',
        to: routes.productAttributes.list,
        icon: SlidersHorizontal,
        adminOnly: true,
        matchPrefixes: [routes.productAttributes.list],
      },
      {
        label: 'Nhãn sản phẩm',
        to: routes.productBadges.list,
        icon: Tag,
        adminOnly: true,
      },
      {
        label: 'Bảng kích cỡ',
        to: routes.sizeGuides.list,
        icon: ClipboardList,
        adminOnly: true,
      },
      {
        label: 'Danh mục sản phẩm',
        to: routes.categories.list,
        icon: Tag,
        matchPrefixes: [routes.categories.list],
      },
      {
        label: 'Thương hiệu',
        to: routes.brands.list,
        icon: Building2,
        matchPrefixes: [routes.brands.list],
      },
    ],
  },
  {
    id: 'sales',
    label: 'Bán hàng',
    items: [
      {
        label: 'Đơn hàng',
        to: routes.orders.list,
        icon: ShoppingCart,
        matchPrefixes: [routes.orders.list],
      },
      {
        label: 'Thanh toán',
        to: routes.payments.list,
        icon: CreditCard,
        matchPrefixes: [routes.payments.list],
      },
      {
        label: 'Tài chính',
        to: routes.finance.summary,
        icon: Landmark,
        adminOnly: true,
        financeRead: true,
        matchPrefixes: [routes.finance.summary],
      },
      {
        label: 'Hoàn tiền ngoài quy trình đổi trả',
        to: routes.refundCases.list,
        icon: CreditCard,
        refundCaseRead: true,
        matchPrefixes: [routes.refundCases.list],
      },
      {
        label: 'Vận đơn',
        to: routes.shipments.list,
        icon: Truck,
        matchPrefixes: [routes.shipments.list],
      },
      {
        label: 'Vận đơn cần xử lý',
        to: routes.shippingExceptions.list,
        icon: AlertTriangle,
        exceptionRead: true,
        matchPrefixes: [routes.shippingExceptions.list],
      },
      {
        label: 'Hóa đơn',
        to: routes.invoices.list,
        icon: FileText,
        matchPrefixes: [routes.invoices.list],
      },
    ],
  },
  {
    id: 'operations',
    label: 'Kho và tồn kho',
    items: [
      {
        label: 'Tồn kho',
        to: routes.inventory.stock,
        icon: Boxes,
        matchPrefixes: [routes.inventory.stock],
      },
      {
        label: 'Hàng giữ chỗ',
        to: routes.inventory.reservations,
        icon: ClipboardList,
        requiresReservationAccess: true,
        matchPrefixes: [routes.inventory.reservations],
      },
      {
        label: 'Kho hàng',
        to: routes.warehouses.list,
        icon: Warehouse,
        matchPrefixes: [routes.warehouses.list, routes.inventory.warehouses],
      },
    ],
  },
  {
    id: 'marketing',
    label: 'Tiếp thị',
    items: [
      {
        label: 'Khuyến mãi',
        to: routes.promotions.list,
        icon: Percent,
        marketingRead: 'promotion',
        matchPrefixes: [routes.promotions.list],
      },
      {
        label: 'Mã giảm giá',
        to: routes.vouchers.list,
        icon: Ticket,
        marketingRead: 'voucher',
        matchPrefixes: [routes.vouchers.list],
      },
    ],
  },
  {
    id: 'customers',
    label: 'Khách hàng',
    items: [
      {
        label: 'Khách hàng',
        to: routes.customers.list,
        icon: UsersRound,
        matchPrefixes: [routes.customers.list],
      },
      {
        label: 'Đánh giá',
        to: routes.reviews.list,
        icon: Star,
        matchPrefixes: [routes.reviews.list],
      },
      ...(isLoyaltyPilotEnabled() ? [
        { label: 'Lượt đổi quà', to: routes.loyalty.redemptions, icon: Gift, matchPrefixes: [routes.loyalty.redemptions, routes.loyalty.reports] },
        { label: 'Chương trình tích điểm', to: routes.loyalty.programs, icon: Gift, adminOnly: true },
        { label: 'Quà đổi điểm', to: routes.loyalty.rewards, icon: Gift, adminOnly: true, matchPrefixes: [routes.loyalty.rewards] },
      ] : []),
    ],
  },
  {
    id: 'integrations',
    label: 'Tích hợp',
    items: [
      {
        label: 'Quy tắc dự kiến thời gian giao hàng',
        to: routes.deliveryRules,
        icon: PackageCheck,
        adminOnly: true,
      },
      {
        label: 'Lịch xử lý và giao hàng',
        to: routes.shippingCalendars,
        icon: PackageCheck,
        adminOnly: true,
      },
      {
        label: 'Miễn phí vận chuyển',
        to: routes.freeShipping,
        icon: PackageCheck,
        adminOnly: true,
      },
      {
        label: 'Chính sách vận chuyển',
        to: routes.shippingPolicy,
        icon: PackageCheck,
        shippingPolicyRead: true,
      },
      {
        label: 'Đối tác vận chuyển',
        to: routes.integrations.shippingProviders.list,
        icon: PackageCheck,
        matchPrefixes: [routes.integrations.shippingProviders.list],
      },
      {
        label: 'Đối tác thanh toán',
        to: routes.integrations.paymentProviders.list,
        icon: Landmark,
        matchPrefixes: [routes.integrations.paymentProviders.list],
      },
    ],
  },
  {
    id: 'administration',
    label: 'Quản trị',
    items: [
      {
        label: 'Cấu hình VAT',
        to: routes.taxConfiguration,
        icon: Landmark,
        adminOnly: true,
      },
      {
        label: 'Nhân viên',
        to: routes.users.list,
        icon: Users,
        adminOnly: true,
        matchPrefixes: [routes.users.list],
      },
      {
        label: 'Nhật ký thao tác',
        to: routes.auditLog.list,
        icon: ClipboardList,
        adminOnly: true,
        matchPrefixes: [routes.auditLog.list],
      },
    ],
  },
];

export const breadcrumbGroupLabels: Record<string, string> = {
  products: 'Danh mục hàng hóa',
  'product-attributes': 'Danh mục hàng hóa',
  'product-badges': 'Danh mục hàng hóa',
  'size-guides': 'Danh mục hàng hóa',
  categories: 'Danh mục hàng hóa',
  brands: 'Danh mục hàng hóa',
  orders: 'Bán hàng',
  payments: 'Bán hàng',
  'refund-cases': 'Bán hàng',
  shipments: 'Bán hàng',
  'shipping-exceptions': 'Bán hàng',
  invoices: 'Bán hàng',
  inventory: 'Kho và tồn kho',
  warehouses: 'Kho và tồn kho',
  promotions: 'Tiếp thị',
  vouchers: 'Tiếp thị',
  customers: 'Khách hàng',
  reviews: 'Khách hàng',
  loyalty: 'Khách hàng',
  users: 'Quản trị',
  'audit-log': 'Quản trị',
};

