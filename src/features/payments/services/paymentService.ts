import { apiClient } from '@/shared/lib/axios';
import type { EntityId, PaginatedResponse } from '@/shared/types/api.types';
import { cleanParams } from '@/shared/utils/cleanParams';
import type {
  Payment,
  PaymentSummary,
  PaymentTransaction,
  PaymentListParams,
  PaymentRefundAudit,
  PaymentWebhookAudit,
  MomoPaymentIntegration,
  PaypalPaymentIntegration,
  UpdateMomoPaymentIntegrationRequest,
  UpdatePaypalPaymentIntegrationRequest,
} from '../types/payment.types';

export const paymentService = {
  async getList(params: PaymentListParams): Promise<PaginatedResponse<PaymentSummary>> {
    const response = await apiClient.get<PaginatedResponse<unknown>>('/admin/payments', {
      params: sanitizePaymentParams(params),
    });

    return {
      ...response,
      items: response.items.map((item) => normalizePaymentSummary(item)),
    };
  },

  async getById(id: EntityId): Promise<Payment> {
    const response = await apiClient.get<unknown>(`/admin/payments/${id}`);
    return normalizePayment(response);
  },

  async getTransactions(id: EntityId): Promise<PaymentTransaction[]> {
    const response = await apiClient.get<unknown[]>(`/admin/payments/${id}/transactions`);
    return response.map((item) => normalizePaymentTransaction(item, id));
  },

  async getRefundAudit(id: EntityId, signal?: AbortSignal): Promise<PaymentRefundAudit[]> {
    const rows = await apiClient.get<unknown[]>(`/admin/payments/${id}/refunds`, { signal });
    return rows.map((item) => {
      const row = toRecord(item);
      return {
        id: asString(row.id),
        refundCode: asString(row.refundCode),
        status: asString(row.status),
        amount: asNumber(row.amount),
        createdAt: asNullableString(row.createdAt),
        refundedAt: asNullableString(row.refundedAt),
      };
    });
  },

  async getWebhookAudit(id: EntityId, signal?: AbortSignal): Promise<PaymentWebhookAudit[]> {
    const rows = await apiClient.get<unknown[]>(`/admin/payments/${id}/webhook-logs`, { signal });
    return rows.map((item) => {
      const row = toRecord(item);
      return {
        id: asString(row.id),
        provider: asString(row.provider),
        status: asString(row.status),
        signatureValid: typeof row.signatureValid === 'boolean' ? row.signatureValid : null,
        createdAt: asNullableString(row.createdAt),
        processedAt: asNullableString(row.processedAt),
      };
    });
  },

  getMomoIntegration: () =>
    apiClient.get<MomoPaymentIntegration>('/admin/payments/integration/momo'),

  updateMomoIntegration: (body: UpdateMomoPaymentIntegrationRequest) =>
    apiClient.put<MomoPaymentIntegration>('/admin/payments/integration/momo', body),

  getPaypalIntegration: () =>
    apiClient.get<PaypalPaymentIntegration>('/admin/payments/integration/paypal'),

  updatePaypalIntegration: (body: UpdatePaypalPaymentIntegrationRequest) =>
    apiClient.put<PaypalPaymentIntegration>('/admin/payments/integration/paypal', body),

  completeCod: (orderId: EntityId) =>
    apiClient.post<Payment>(`/admin/payments/order/${orderId}/complete`),
};

function sanitizePaymentParams(params: PaymentListParams) {
  return cleanParams({
    page: params.page,
    size: params.size,
    sort: params.sort,
    orderCode: normalizeString(params.orderCode),
    method: isPaymentFilterMethod(params.method) ? params.method : undefined,
    status: params.status,
    dateFrom: normalizeString(params.dateFrom),
    dateTo: normalizeString(params.dateTo),
  });
}

export function isPaymentFilterMethod(value: unknown): value is PaymentListParams['method'] & string {
  return value === 'COD' || value === 'ONLINE' || value === 'EXCHANGE';
}

function normalizePaymentSummary(input: unknown): PaymentSummary {
  const record = toRecord(input);

  return {
    id: asString(record.id),
    orderId: asString(record.orderId),
    orderCode: asString(record.orderCode),
    paymentCode: asString(record.paymentCode),
    customer: normalizeCustomer(record),
    method: asString(record.method) as PaymentSummary['method'],
    status: asString(record.status) as PaymentSummary['status'],
    amount: asNumber(record.amount),
    paidAt: asNullableString(record.paidAt),
    transactionId: asNullableString(record.transactionId ?? record.providerTxnId),
    createdAt: asString(record.createdAt),
    updatedAt: asString(record.updatedAt ?? record.createdAt),
  };
}

function normalizePayment(input: unknown): Payment {
  const record = toRecord(input);
  const summary = normalizePaymentSummary(record);

  return {
    ...summary,
    failureReason: asNullableString(record.failureReason),
  };
}

function normalizePaymentTransaction(input: unknown, paymentId: EntityId): PaymentTransaction {
  const record = toRecord(input);

  return {
    id: asString(record.id),
    paymentId: asString(record.paymentId ?? paymentId),
    type: asString(record.type ?? record.method ?? record.transactionCode),
    amount: asNumber(record.amount),
    status: asString(record.status),
    gatewayRef: asNullableString(record.gatewayRef ?? record.providerTxnId),
    note: asNullableString(record.note),
    provider: asNullableString(record.provider),
    referenceType: asNullableString(record.referenceType),
    createdAt: asString(record.createdAt),
  };
}

function normalizeCustomer(record: Record<string, unknown>) {
  const customer = toRecord(record.customer);

  return {
    id: asString(customer.id ?? record.customerId),
    fullName: asString(customer.fullName ?? record.customerName ?? record.receiverName),
    email: asString(customer.email ?? record.customerEmail),
    phone: asString(customer.phone ?? record.customerPhone ?? record.receiverPhone),
  };
}

function toRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function asNullableString(value: unknown): string | null {
  return value == null || value === '' ? null : String(value);
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function normalizeString(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
