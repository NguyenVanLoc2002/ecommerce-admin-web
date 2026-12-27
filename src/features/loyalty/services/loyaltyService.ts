import { apiClient } from '@/shared/lib/axios';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type {
  ActionInput, LedgerRow, LoyaltyPermission, PageInput, Program, ProgramInput, Publication, Redemption, RedemptionListInput, Reward, RewardInput,
} from '../types/loyalty.types';

const base = '/admin/loyalty';
const idPath = (id: string) => encodeURIComponent(id);
const keyHeader = (key: string) => ({ headers: { 'Idempotency-Key': key } });

export const loyaltyService = {
  capabilities: (signal?: AbortSignal) => apiClient.get<LoyaltyPermission[]>(`${base}/capabilities`, { signal }),
  programs: (params: PageInput, signal?: AbortSignal) => apiClient.get<PaginatedResponse<Program>>(`${base}/programs`, { params, signal }),
  program: (id: string, signal?: AbortSignal) => apiClient.get<Program>(`${base}/programs/${idPath(id)}`, { signal }),
  saveProgram: (id: string | undefined, body: ProgramInput, key: string) => id
    ? apiClient.put<Program>(`${base}/programs/${idPath(id)}`, body, keyHeader(key))
    : apiClient.post<Program>(`${base}/programs`, body, keyHeader(key)),
  publishProgram: (id: string, body: Publication, key: string) => apiClient.put<Program>(
    `${base}/programs/${idPath(id)}/publication`, body, keyHeader(key),
  ),
  rewards: (params: PageInput, signal?: AbortSignal) => apiClient.get<PaginatedResponse<Reward>>(`${base}/rewards`, { params, signal }),
  reward: (id: string, signal?: AbortSignal) => apiClient.get<Reward>(`${base}/rewards/${idPath(id)}`, { signal }),
  saveReward: (id: string | undefined, body: RewardInput, key: string) => id
    ? apiClient.put<Reward>(`${base}/rewards/${idPath(id)}`, body, keyHeader(key))
    : apiClient.post<Reward>(`${base}/rewards`, body, keyHeader(key)),
  publishReward: (id: string, body: Publication, key: string) => apiClient.put<Reward>(
    `${base}/rewards/${idPath(id)}/publication`, body, keyHeader(key),
  ),
  redemptions: (params: RedemptionListInput, signal?: AbortSignal) => apiClient.get<PaginatedResponse<Redemption>>(
    `${base}/redemptions`, { params, signal },
  ),
  redemption: (id: string, signal?: AbortSignal) => apiClient.get<Redemption>(`${base}/redemptions/${idPath(id)}`, { signal }),
  act: (id: string, body: ActionInput, key: string) => apiClient.post<Redemption>(
    `${base}/redemptions/${idPath(id)}/actions`, body, keyHeader(key),
  ),
  ledger: (customerId: string, params: PageInput & { documentRef?: string }, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<LedgerRow>>(
      `/admin/customers/${idPath(customerId)}/membership/ledger`, { params, signal },
    ),
};
