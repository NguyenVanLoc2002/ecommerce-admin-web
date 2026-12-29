import { Badge } from './Badge';
import type {
  AuditAction,
  OrderStatus,
  OrderPaymentStatus,
  PaymentStatus,
  ShipmentStatus,
  InvoiceStatus,
  ReviewStatus,
  ProductStatus,
  VariantStatus,
  EntityStatus,
} from '@/shared/types/enums';
import { auditLabel } from '@/features/audit-log/auditLabels';

type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const softDeleteStatusMap = {
  ACTIVE: { label: 'Đang hoạt động', variant: 'success' as const },
  DELETED: { label: 'Đã xóa', variant: 'danger' as const },
};

const orderStatusMap: Record<OrderStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Chờ xác nhận', variant: 'warning' },
  AWAITING_PAYMENT: { label: 'Chờ thanh toán', variant: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', variant: 'info' },
  PROCESSING: { label: 'Đang xử lý', variant: 'primary' },
  SHIPPED: { label: 'Đã gửi hàng', variant: 'primary' },
  DELIVERED: { label: 'Đã giao', variant: 'success' },
  COMPLETED: { label: 'Đã hoàn tất', variant: 'success' },
  CANCELLED: { label: 'Đã hủy', variant: 'danger' },
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'default' },
};

const paymentStatusMap: Record<PaymentStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Chờ thanh toán', variant: 'warning' },
  INITIATED: { label: 'Đã khởi tạo giao dịch', variant: 'info' },
  PAID: { label: 'Đã thanh toán', variant: 'success' },
  FAILED: { label: 'Thanh toán thất bại', variant: 'danger' },
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'default' },
  PARTIALLY_REFUNDED: { label: 'Đã hoàn một phần', variant: 'warning' },
  CANCELLED: { label: 'Đã hủy', variant: 'danger' },
};

const orderPaymentStatusMap: Record<OrderPaymentStatus, { label: string; variant: BadgeVariant }> = {
  NOT_REQUIRED: { label: 'Không cần thanh toán', variant: 'default' },
  PENDING: { label: 'Chờ thanh toán', variant: 'warning' },
  PAID: { label: 'Đã thanh toán', variant: 'success' },
  FAILED: { label: 'Thanh toán thất bại', variant: 'danger' },
  PARTIALLY_REFUNDED: paymentStatusMap.PARTIALLY_REFUNDED,
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'default' },
  CANCELLED: { label: 'Đã hủy', variant: 'danger' },
};

const shipmentStatusMap: Record<ShipmentStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Chờ lấy hàng', variant: 'warning' },
  PICKING: { label: 'Đang lấy hàng', variant: 'info' },
  IN_TRANSIT: { label: 'Đang vận chuyển', variant: 'primary' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', variant: 'info' },
  DELIVERED: { label: 'Đã giao', variant: 'success' },
  FAILED: { label: 'Giao thất bại', variant: 'danger' },
  RETURNED: { label: 'Đã hoàn hàng', variant: 'default' },
};

const invoiceStatusMap: Record<InvoiceStatus, { label: string; variant: BadgeVariant }> = {
  ISSUED: { label: 'Đã phát hành', variant: 'info' },
  PAID: { label: 'Đã thanh toán', variant: 'success' },
  PARTIALLY_REFUNDED: { label: 'Đã hoàn một phần', variant: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'danger' },
  VOIDED: { label: 'Đã hủy hiệu lực', variant: 'danger' },
};

const reviewStatusMap: Record<ReviewStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Chờ duyệt', variant: 'warning' },
  APPROVED: { label: 'Đã duyệt', variant: 'success' },
  REJECTED: { label: 'Đã từ chối', variant: 'danger' },
};

const productStatusMap: Record<ProductStatus, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: 'Bản nháp', variant: 'default' },
  PUBLISHED: { label: 'Đã xuất bản', variant: 'success' },
  ARCHIVED: { label: 'Đã lưu trữ', variant: 'warning' },
};

const variantStatusMap: Record<VariantStatus, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: 'Đang hoạt động', variant: 'success' },
  INACTIVE: { label: 'Ngừng hoạt động', variant: 'default' },
};

const entityStatusMap: Record<EntityStatus, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: 'Đang hoạt động', variant: 'success' },
  INACTIVE: { label: 'Ngừng hoạt động', variant: 'default' },
};

const auditActionVariantMap: Record<AuditAction, BadgeVariant> = {
  LOGIN_SUCCESS: 'success',
  LOGIN_FAILURE: 'danger',
  LOGOUT: 'default',
  TOKEN_REFRESH: 'info',
  USER_REGISTERED: 'info',
  USER_CREATED: 'info',
  USER_UPDATED: 'primary',
  USER_DISABLED: 'danger',
  USER_ENABLED: 'success',
  PRODUCT_CREATED: 'info',
  PRODUCT_UPDATED: 'primary',
  PRODUCT_PUBLISHED: 'success',
  PRODUCT_DELETED: 'danger',
  CATEGORY_CREATED: 'info',
  CATEGORY_UPDATED: 'primary',
  CATEGORY_DELETED: 'danger',
  BRAND_CREATED: 'info',
  BRAND_UPDATED: 'primary',
  BRAND_DELETED: 'danger',
  ORDER_CREATED: 'info',
  ORDER_CONFIRMED: 'primary',
  ORDER_PROCESSING: 'primary',
  ORDER_SHIPPED: 'primary',
  ORDER_DELIVERED: 'success',
  ORDER_CANCELLED: 'danger',
  ORDER_COMPLETED: 'success',
  PAYMENT_CREATED: 'info',
  PAYMENT_COD_COMPLETED: 'success',
  PAYMENT_CALLBACK_SUCCESS: 'success',
  PAYMENT_CALLBACK_FAILED: 'danger',
  INVENTORY_ADJUSTED: 'warning',
  PROMOTION_CREATED: 'info',
  PROMOTION_UPDATED: 'primary',
  PROMOTION_DELETED: 'danger',
  VOUCHER_CREATED: 'info',
  VOUCHER_UPDATED: 'primary',
  VOUCHER_APPLIED: 'success',
  VOUCHER_RELEASED: 'warning',
  SHIPMENT_CREATED: 'info',
  SHIPMENT_STATUS_UPDATED: 'primary',
  INVOICE_GENERATED: 'info',
  INVOICE_STATUS_UPDATED: 'primary',
  REVIEW_SUBMITTED: 'info',
  REVIEW_APPROVED: 'success',
  REVIEW_REJECTED: 'danger',
};

type StatusBadgeProps =
  | { type: 'audit-action'; status: string | null | undefined }
  | { type: 'order'; status: string | null | undefined }
  | { type: 'order-payment'; status: string | null | undefined }
  | { type: 'payment'; status: string | null | undefined }
  | { type: 'shipment'; status: string | null | undefined }
  | { type: 'invoice'; status: string | null | undefined }
  | { type: 'review'; status: string | null | undefined }
  | { type: 'product'; status: string | null | undefined }
  | { type: 'variant'; status: string | null | undefined }
  | { type: 'entity'; status: string | null | undefined }
  | { type: 'soft-delete'; status: boolean | string | null | undefined };

function fallbackStatus() {
  return {
    label: 'Trạng thái chưa xác định',
    variant: 'default' as const,
  };
}

function isAuditAction(status: string): status is AuditAction {
  return Object.prototype.hasOwnProperty.call(auditActionVariantMap, status);
}

export function StatusBadge(props: StatusBadgeProps & { label?: string }) {
  let resolved: { label: string; variant: BadgeVariant };

  switch (props.type) {
    case 'audit-action': {
      if (typeof props.status === 'string' && isAuditAction(props.status)) {
        resolved = {
          label: auditLabel(props.status),
          variant: auditActionVariantMap[props.status],
        };
      } else {
        resolved = fallbackStatus();
      }
      break;
    }
    case 'order': {
      resolved = orderStatusMap[props.status as OrderStatus] ?? fallbackStatus();
      break;
    }
    case 'order-payment': {
      resolved =
        orderPaymentStatusMap[props.status as OrderPaymentStatus] ?? fallbackStatus();
      break;
    }
    case 'payment': {
      resolved = paymentStatusMap[props.status as PaymentStatus] ?? fallbackStatus();
      break;
    }
    case 'shipment': {
      resolved = shipmentStatusMap[props.status as ShipmentStatus] ?? fallbackStatus();
      break;
    }
    case 'invoice': {
      resolved = invoiceStatusMap[props.status as InvoiceStatus] ?? fallbackStatus();
      break;
    }
    case 'review': {
      resolved = reviewStatusMap[props.status as ReviewStatus] ?? fallbackStatus();
      break;
    }
    case 'product': {
      resolved = productStatusMap[props.status as ProductStatus] ?? fallbackStatus();
      break;
    }
    case 'variant': {
      resolved = variantStatusMap[props.status as VariantStatus] ?? fallbackStatus();
      break;
    }
    case 'entity': {
      resolved = entityStatusMap[props.status as EntityStatus] ?? fallbackStatus();
      break;
    }
    case 'soft-delete': {
      const state =
        props.status === true
          ? 'DELETED'
          : props.status === false
            ? 'ACTIVE'
            : props.status;
      resolved =
        softDeleteStatusMap[state as keyof typeof softDeleteStatusMap] ?? fallbackStatus();
      break;
    }
  }

  return <Badge variant={resolved.variant} dot>{props.label ?? resolved.label}</Badge>;
}
