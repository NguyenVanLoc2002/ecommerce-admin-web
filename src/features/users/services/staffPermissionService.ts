import { apiClient } from '@/shared/lib/axios';
import { GLOBAL_SCOPE } from '../types/staffPermission.types';
import type {
  StaffOverrideChange,
  StaffOverrideDraft,
  StaffOverridePreview,
  StaffPermissions,
  StaffRoleChange,
  StaffRolePreview,
} from '../types/staffPermission.types';

export const staffPermissionService = {
  get: (id: string, signal: AbortSignal) =>
    apiClient.get<StaffPermissions>(`/admin/users/${id}/permissions`, { signal }),

  getOwn: (signal: AbortSignal) =>
    apiClient.get<StaffPermissions>('/admin/permissions/me', { signal }),

  previewRoles: (id: string, roles: StaffRoleChange['roles']) =>
    apiClient.post<StaffRolePreview>(`/admin/users/${id}/permissions/preview`, { roles }),

  previewOverride: (id: string, { code, ...draft }: StaffOverrideDraft) =>
    apiClient.post<StaffOverridePreview>(
      `/admin/users/${id}/permissions/${encodeURIComponent(code)}/override/preview`,
      { ...draft, scope: GLOBAL_SCOPE },
    ),

  saveOverride: (id: string, { code, ...change }: StaffOverrideChange) =>
    apiClient.put<StaffPermissions>(
      `/admin/users/${id}/permissions/${encodeURIComponent(code)}/override`,
      {
        ...change,
        scope: GLOBAL_SCOPE,
      },
    ),
};

export interface AssignmentView {
  userId: string;
  kind: 'STAFF_ACCESS' | 'ADMIN_DELEGATION';
  warehouseIds: string[];
  candidates?: { id: string; name: string }[];
  version: string;
}
export interface AssignmentChange {
  warehouseId: string;
  assigned: boolean;
  version: string;
  reason: string;
}
export const warehouseAssignments = {
  get: (id: string, signal: AbortSignal) =>
    apiClient.get<AssignmentView>(`/admin/users/${encodeURIComponent(id)}/warehouse-assignments`, {
      signal,
    }),
  set: (id: string, { warehouseId, ...body }: AssignmentChange) =>
    apiClient.put<AssignmentView>(
      `/admin/users/${encodeURIComponent(id)}/warehouse-assignments/${encodeURIComponent(warehouseId)}`,
      body,
    ),
};
