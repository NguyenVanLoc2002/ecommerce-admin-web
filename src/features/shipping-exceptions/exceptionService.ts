import { apiClient } from '@/shared/lib/axios';
import type { PaginatedResponse } from '@/shared/types/api.types';

export type SourceFamily =
  | 'BOOKING_UNKNOWN'
  | 'CANCELLATION_UNKNOWN'
  | 'DELIVERY_FAILED'
  | 'SHIPMENT_RETURNED';
export type TaskState = 'OPEN' | 'IN_PROGRESS' | 'HANDOFF' | 'RESOLVED';
export type SourceState =
  | 'UNKNOWN'
  | 'PENDING'
  | 'SUCCEEDED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'FAILED'
  | 'RETURNED';
export type Action = 'assign' | 'start' | 'handoff' | 'reopen' | 'close';
export type Capabilities = { canRead: boolean; canManage: boolean; canClose: boolean };
export interface ExceptionTask {
  id: string;
  sourceFamily: SourceFamily;
  sourceId: string;
  occurrenceId: string;
  orderId: string;
  orderCode?: string;
  shipmentId?: string;
  shipmentCode?: string;
  carrier?: string;
  sourceState: SourceState;
  sourceEvidenceId?: string;
  sourceVersion?: number;
  sourceResolved: boolean;
  scopeStatus: 'COMPLETE' | 'INCOMPLETE';
  warehouseIds: string[];
  warehouses: { id: string; name?: string }[];
  taskState: TaskState;
  assigneeId?: string;
  assigneeName?: string;
  priority?: string;
  dueAt?: string;
  writeVersion: number;
  createdAt: string;
  updatedAt: string;
  canManage: boolean;
  canClose: boolean;
  canReopen: boolean;
}
export interface TaskSnapshot {
  taskState?: TaskState;
  sourceState?: SourceState;
  assigneeId?: string;
  writeVersion?: number;
}
export interface ExceptionHistory {
  id: string;
  revision: number;
  actorId?: string;
  action: string;
  reason: string;
  beforeState?: TaskSnapshot;
  afterState: TaskSnapshot;
  createdAt: string;
}
export interface ExceptionFilters {
  sourceFamily?: SourceFamily;
  taskState?: TaskState;
  sourceState?: SourceState;
  warehouseId?: string;
  assigneeId?: string;
}
export type Assignee = { id: string; displayName: string };
export type Warehouse = { id: string; name: string };
export type Command = {
  writeVersion: number;
  idempotencyKey: string;
  reason: string;
  assigneeId?: string | null;
};
export type Receipt = {
  id: string;
  writeVersion: number;
  taskState: TaskState;
  sourceState: SourceState;
};
const path = '/admin/shipment-exceptions';
export const exceptionService = {
  capabilities: () => apiClient.get<Capabilities>(path + '/capabilities'),
  list: (page: number, size: number, filters: ExceptionFilters) =>
    apiClient.get<PaginatedResponse<ExceptionTask>>(path, { params: { page, size, ...filters } }),
  get: (id: string) => apiClient.get<ExceptionTask>(path + '/' + id),
  history: (id: string, page: number) =>
    apiClient.get<PaginatedResponse<ExceptionHistory>>(path + '/' + id + '/history', {
      params: { page, size: 10 },
    }),
  assignees: (id: string, page: number) =>
    apiClient.get<PaginatedResponse<Assignee>>(path + '/' + id + '/assignees', {
      params: { page, size: 20 },
    }),
  warehouses: (page: number) =>
    apiClient.get<PaginatedResponse<Warehouse>>(path + '/filters/warehouses', {
      params: { page, size: 20 },
    }),
  filterAssignees: (page: number) =>
    apiClient.get<PaginatedResponse<Assignee>>(path + '/filters/assignees', {
      params: { page, size: 20 },
    }),
  mutate: (id: string, action: Action, command: Command) =>
    apiClient.post<Receipt>(path + '/' + id + '/' + action, command),
};
