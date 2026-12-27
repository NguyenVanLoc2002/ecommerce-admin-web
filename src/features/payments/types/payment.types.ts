import type { PaginationParams, EntityId } from '@/shared/types/api.types';
import type { PaymentMethod, PaymentStatus } from '@/shared/types/enums';

export interface PaymentCustomer {
  id: EntityId;
  fullName: string;
  email: string;
  phone: string;
}

export interface PaymentSummary {
  id: EntityId;
  orderId: EntityId;
  orderCode: string;
  paymentCode: string;
  customer: PaymentCustomer;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number | null;
  paidAt: string | null;
  transactionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: EntityId;
  orderId: EntityId;
  orderCode: string;
  paymentCode: string;
  customer: PaymentCustomer;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number | null;
  paidAt: string | null;
  transactionId: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: EntityId;
  paymentId: EntityId;
  type: string;
  amount: number | null;
  status: string;
  gatewayRef: string | null;
  provider?: string | null;
  note: string | null;
  referenceType: string | null;
  createdAt: string;
}

export type PaymentFilterMethod = 'COD' | 'ONLINE' | 'EXCHANGE';

export interface PaymentRefundAudit {
  id: string;
  refundCode: string;
  status: string;
  amount: number | null;
  createdAt: string | null;
  refundedAt: string | null;
}

export interface PaymentWebhookAudit {
  id: string;
  provider: string;
  status: string;
  signatureValid: boolean | null;
  createdAt: string | null;
  processedAt: string | null;
}

export interface PaymentListParams extends PaginationParams {
  orderCode?: string;
  method?: PaymentFilterMethod;
  status?: PaymentStatus;
  dateFrom?: string;
  dateTo?: string;
}

export interface MomoPaymentIntegration {
  provider: string;
  managedInDatabase: boolean;
  enabled: boolean;
  environment: string | null;
  hasPartnerCode: boolean;
  hasAccessKey: boolean;
  hasSecretKey: boolean;
  createUrl: string | null;
  redirectUrl: string | null;
  ipnUrl: string | null;
  requestType: string | null;
  lang: string | null;
  connectTimeoutMs: number | null;
  readTimeoutMs: number | null;
}

export interface UpdateMomoPaymentIntegrationRequest {
  enabled?: boolean;
  environment?: string;
  partnerCode?: string;
  accessKey?: string;
  secretKey?: string;
  createUrl?: string;
  redirectUrl?: string;
  ipnUrl?: string;
  requestType?: string;
  lang?: string;
  connectTimeoutMs?: number | null;
  readTimeoutMs?: number | null;
}

export interface PaypalPaymentIntegration {
  provider: string;
  managedInDatabase: boolean;
  enabled: boolean;
  environment: string | null;
  hasClientId: boolean;
  hasClientSecret: boolean;
  baseUrl: string | null;
  returnUrl: string | null;
  cancelUrl: string | null;
  webhookId: string | null;
  currency: string | null;
  brandName: string | null;
  locale: string | null;
  userAction: string | null;
  paymentMethodPreference: string | null;
  shippingPreference: string | null;
  conversionRateVndToUsd: number | null;
  conversionRateSource: string;
  connectTimeoutMs: number | null;
  readTimeoutMs: number | null;
}

export interface UpdatePaypalPaymentIntegrationRequest {
  enabled?: boolean;
  environment?: string;
  clientId?: string;
  clientSecret?: string;
  baseUrl?: string;
  returnUrl?: string;
  cancelUrl?: string;
  webhookId?: string;
  currency?: string;
  brandName?: string;
  locale?: string;
  userAction?: string;
  paymentMethodPreference?: string;
  shippingPreference?: string;
  conversionRateVndToUsd?: number | null;
  connectTimeoutMs?: number | null;
  readTimeoutMs?: number | null;
}
