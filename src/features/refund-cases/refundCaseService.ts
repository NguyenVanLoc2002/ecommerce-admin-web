import { apiClient } from '@/shared/lib/axios';
import type { PaginatedResponse } from '@/shared/types/api.types';

export const refundStates = [
  'REQUESTED',
  'APPROVED',
  'EXECUTING',
  'UNKNOWN',
  'VERIFY_PENDING',
  'SETTLED',
  'CANCELLED',
] as const;
export type RefundState = (typeof refundStates)[number];
export const refundActions = [
  'approve',
  'reject',
  'begin',
  'submit-evidence',
  'mark-unknown',
  'verify',
  'release',
  'cancel',
] as const;
export type RefundAction = (typeof refundActions)[number];
export type ReasonCategory = 'PREPAID_CANCELLED' | 'PREPAID_ERROR' | 'COD_PAID';
export type Money = number | string;
export const evidenceSources = [
  'BANK_TRANSFER_RECEIPT',
  'PROVIDER_TRANSACTION_RECORD',
  'SIGNED_INTERNAL_COD_RECEIPT',
] as const;
export type EvidenceSource = (typeof evidenceSources)[number];
export type CollectionChronology = 'DOCUMENTARY_CONFIRMATION_REQUIRED';
export type ChronologyStatus =
  | 'PENDING_TRANSFER_PROOF'
  | 'MISSING_TRUSTED_MILESTONE'
  | 'CONTRADICTORY'
  | 'DOCUMENTARY_CONFIRMATION_REQUIRED';

export interface RefundCapabilities {
  enabled: boolean;
  canRead: boolean;
  canRequest: boolean;
  canApprove: boolean;
  canExecute: boolean;
  canVerify: boolean;
}
export interface RefundEligibility {
  paymentId: string;
  paymentCode: string;
  orderId: string;
  orderCode: string;
  amount: Money;
  heldAmount: Money;
  refundedAmount: Money;
  remainingAmount: Money;
  currency: string;
  settlementCurrency: string;
  eligible: boolean;
  reason: string;
  collectionEvidenceId?: string | null;
}
export interface RefundCase {
  id: string;
  paymentId: string;
  paymentCode: string;
  orderId: string;
  orderCode: string;
  refundId: string;
  refundCode: string;
  amount: Money;
  currency: string;
  state: RefundState;
  writeVersion: string;
  reasonCategory: ReasonCategory;
  reason: string;
  makerId: string;
  checkerId?: string | null;
  executorId?: string | null;
  verifierId?: string | null;
  settlementAccount?: string | null;
  settlementReference?: string | null;
  settlementCurrency?: string | null;
  settlementAmount?: Money | null;
  evidenceRef?: string | null;
  evidenceSource?: EvidenceSource | null;
  actualTransferAt?: string | null;
  evidenceRecordedAt?: string | null;
  collectionObservedAt?: string | null;
  approvedAt?: string | null;
  collectionChronology?: CollectionChronology | null;
  evidenceRevision?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  chronologyStatus?: ChronologyStatus | null;
  allowedActions: RefundAction[];
}
export interface RefundHistory {
  revision: number | string;
  actorId: string;
  action: string;
  reason: string;
  beforeState?: RefundState | null;
  afterState: RefundState;
  confirmedCollectionBeforeTransfer?: boolean | null;
  evidenceRef?: string | null;
  evidenceSource?: EvidenceSource | null;
  actualTransferAt?: string | null;
  evidenceRecordedAt?: string | null;
  collectionObservedAt?: string | null;
  approvedAt?: string | null;
  collectionChronology?: CollectionChronology | null;
  evidenceRevision?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
}
export interface RefundCreate {
  paymentId: string;
  amount: string;
  reasonCategory: ReasonCategory;
  reason: string;
}
export interface RefundCommand {
  writeVersion: string;
  reason: string;
  settlementAccount?: string;
  settlementReference?: string;
  settlementCurrency?: string;
  settlementAmount?: string;
  evidenceRef?: string;
  evidenceSource?: EvidenceSource;
  actualTransferAt?: string;
  evidenceKind?: 'SINGLE_TRANSFER';
  confirmedSingleTransfer?: boolean;
  confirmedCollectionBeforeTransfer?: boolean;
  confirmedNoDebit?: boolean;
}
const path = '/admin/refund-cases';
export const refundCaseService = {
  capabilities: (signal?: AbortSignal) =>
    apiClient.get<RefundCapabilities>(path + '/capabilities', { signal }),
  list: (page: number, state?: RefundState, paymentId?: string, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<RefundCase>>(path, {
      params: { page, size: 20, state, paymentId },
      signal,
    }),
  get: (id: string, signal?: AbortSignal) => apiClient.get<RefundCase>(path + '/' + id, { signal }),
  history: (id: string, page: number, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<RefundHistory>>(path + '/' + id + '/history', {
      params: { page, size: 20 },
      signal,
    }),
  eligibility: (paymentId: string, signal?: AbortSignal) =>
    apiClient.get<RefundEligibility>(path + '/payments/' + paymentId + '/eligibility', { signal }),
  create: (body: RefundCreate, key: string) =>
    apiClient.post<RefundCase>(path, { ...body, idempotencyKey: key }, { noAuthReplay: true }),
  command: (id: string, action: RefundAction, body: RefundCommand, key: string) =>
    apiClient.post<RefundCase>(
      path + '/' + id + '/' + action,
      { ...body, idempotencyKey: key },
      { noAuthReplay: true },
    ),
};
