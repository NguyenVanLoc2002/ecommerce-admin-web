import { apiClient } from '@/shared/lib/axios';
import type { PaginatedResponse } from '@/shared/types/api.types';
import { cleanParams } from '@/shared/utils/cleanParams';
import type {
  AdjustmentEvidence,
  AdjustmentInput,
  MembershipAdjustment,
  MembershipLedgerEntry,
  MembershipLedgerParams,
  MembershipRedemption,
} from '../types/membership.types';

const membershipPath = (customerId: string) => `/admin/customers/${customerId}/membership`;

export const membershipService = {
  history: (customerId: string, params: MembershipLedgerParams, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<MembershipLedgerEntry>>(
      `${membershipPath(customerId)}/ledger`,
      {
        params: cleanParams(params),
        signal,
      },
    ),

  adjustments: (customerId: string, page: number, size: number, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<MembershipAdjustment>>(
      `${membershipPath(customerId)}/adjustments`,
      { params: { page, size }, signal },
    ),

  propose: (customerId: string, body: AdjustmentInput, key: string) =>
    apiClient.post<MembershipAdjustment>(`${membershipPath(customerId)}/adjustments`, body, {
      headers: { 'Idempotency-Key': key },
    }),

  approve: (customerId: string, adjustmentId: string, body: AdjustmentEvidence, key: string) =>
    apiClient.post<MembershipAdjustment>(
      `${membershipPath(customerId)}/adjustments/${adjustmentId}/approval`,
      body,
      { headers: { 'Idempotency-Key': key } },
    ),

  redemption: (redemptionId: string, signal?: AbortSignal) =>
    apiClient.get<MembershipRedemption>(`/admin/loyalty/redemptions/${redemptionId}`, { signal }),
};
