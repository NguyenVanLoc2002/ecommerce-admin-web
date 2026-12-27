import type { AdminOrderFulfillment } from '@/shared/utils/orderShipmentEligibility';
import type { ReturnPolicy } from '@/shared/types/returnPolicy';
import type { PaginationParams, EntityId } from '@/shared/types/api.types';
import type {
  CarrierProviderType,
  OrderStatus,
  OrderPaymentStatus,
  PaymentMethod,
} from '@/shared/types/enums';

export interface OrderItem {
  id: EntityId;
  variantId: EntityId;
  productId?: EntityId;
  returnPolicySnapshot?: ReturnPolicy;
  productName: string;
  variantName: string;
  sku: string;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  productImageUrl?: string | null;
  variantImageUrl?: string | null;
  productPrimaryImageUrl?: string | null;
  variantPrimaryImageUrl?: string | null;
  productMedias?: OrderItemMedia[];
  variantMedias?: OrderItemMedia[];
  unitPrice: number;
  salePrice?: number | null;
  quantity: number;
  lineTotal: number | null;
  discountAmount: number;
}

export interface OrderItemMedia {
  id?: EntityId;
  mediaUrl: string;
  mediaType?: string;
  sortOrder?: number;
  primary?: boolean;
  variantId?: EntityId | null;
}

export interface Order {
  id: EntityId;
  orderCode: string;
  customerId: EntityId;
  customerNameSnapshot: string | null;
  customerEmailSnapshot: string | null;
  customerSnapshotAvailable: boolean;
  currentCustomerName: string | null;
  currentCustomerEmail: string | null;
  currentCustomerProfileAvailable: boolean | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus | null;
  adminFulfillment?: AdminOrderFulfillment | null;
  receiverName: string;
  receiverPhone: string;
  shippingStreet: string;
  shippingWard: string;
  shippingDistrict: string;
  shippingCity: string;
  shippingPostalCode: string | null;
  carrierId: EntityId | null;
  carrierCode: string | null;
  carrierName: string | null;
  carrierProviderType: CarrierProviderType | null;
  subTotal: number;
  discountAmount: number;
  shippingFee: number;
  freeShippingSnapshot?: { policyRevision: number; threshold: number; eligibleAmount: number; quotedFee: number };
  totalAmount: number;
  voucherCode: string | null;
  customerNote: string | null;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderSummary {
  id: EntityId;
  orderCode: string;
  customerId: EntityId;
  customerNameSnapshot: string | null;
  customerEmailSnapshot: string | null;
  customerSnapshotAvailable: boolean;
  customerName: string | null;
  customerEmail: string | null;
  currentCustomerProfileAvailable: boolean;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus | null;
  paymentMethod: PaymentMethod | null;
  shipmentStatus: string | null;
  shipmentCreationEligible?: boolean;
  carrier: string | null;
  trackingNumber: string | null;
  attention: string | null;
  attentionReason: string | null;
  totalAmount: number;
  createdAt: string;
}

export interface OrderListParams extends PaginationParams {
  customerId?: EntityId;
  keyword?: string;
  status?: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  paymentMethod?: PaymentMethod;
  shipmentStatus?: string;
  createdFrom?: string;
  createdTo?: string;
}

export type OrderAction = 'confirm' | 'process' | 'deliver' | 'complete' | 'cancel';
