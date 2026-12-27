import { apiClient } from '@/shared/lib/axios';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { PageInput } from '../types/loyalty.types';
import type {
  Assignee, AssignmentInput, OperationsCapabilities, OperationsHistory, PreparationInput,
  RedemptionOperations, ReportFilter, ReportPageInput, ReportRow, ReportSnapshot,
} from '../types/loyaltyOperations.types';

const base = '/admin/loyalty';
const detail = (id: string) => `${base}/redemptions/${encodeURIComponent(id)}/operations`;
const command = (key: string) => ({ headers: { 'Idempotency-Key': key }, noAuthReplay: true as const });

export const loyaltyOperationsService = {
  capabilities: (signal?: AbortSignal) => apiClient.get<OperationsCapabilities>(`${base}/operations/capabilities`, { signal }),
  list: (ids: string[], signal?: AbortSignal) => apiClient.get<RedemptionOperations[]>(
    `${base}/operations/redemptions`, { params: { ids: ids.join(',') }, signal },
  ),
  get: (id: string, signal?: AbortSignal) => apiClient.get<RedemptionOperations>(detail(id), { signal }),
  assignees: (signal?: AbortSignal) => apiClient.get<Assignee[]>(`${base}/operations/assignees`, { signal }),
  history: (id: string, params: PageInput, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<OperationsHistory>>(`${detail(id)}/history`, { params, signal }),
  assignment: (id: string, body: AssignmentInput, key: string) =>
    apiClient.put<RedemptionOperations>(`${detail(id)}/assignment`, body, command(key)),
  preparation: (id: string, body: PreparationInput, key: string) =>
    apiClient.put<RedemptionOperations>(`${detail(id)}/preparation`, body, command(key)),
  createSnapshot: (filter: ReportFilter) =>
    apiClient.post<ReportSnapshot>(`${base}/operations/report-snapshots`, filter, { noAuthReplay: true }),
  rows: (token: string, params: ReportPageInput, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<ReportRow>>(
      `${base}/operations/report-snapshots/${encodeURIComponent(token)}/rows`, { params, signal },
    ),
};
