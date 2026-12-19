import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { useAuthStore } from '@/shared/stores/authStore';
import { staffPermissionService } from '../services/staffPermissionService';
import { userService } from '../services/userService';
import type {
  StaffOverrideChange,
  StaffOverrideDraft,
  StaffRoleChange,
} from '../types/staffPermission.types';

export function useStaffPermissions(id: string) {
  return useQuery({
    queryKey: queryKeys.users.permissions(id),
    queryFn: ({ signal }) => staffPermissionService.get(id, signal),
    staleTime: 0,
    retry: false,
  });
}

export function useStaffSessionPermissions(options?: {
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
  refetchInterval?: number;
}) {
  const actorKey = useAuthStore(({ user }) => {
    if (user?.id != null) return user.id;
    return user?.email ? `email:${user.email}` : undefined;
  });
  return useQuery({
    queryKey: queryKeys.users.sessionPermissions(actorKey ?? ''),
    queryFn: ({ signal }) => staffPermissionService.getOwn(signal),
    staleTime: 0,
    retry: false,
    ...options,
    enabled: actorKey != null && options?.enabled !== false,
  });
}

export function usePreviewStaffPermissionChange(id: string) {
  return useMutation({
    mutationFn: async (
      change:
        | { kind: 'roles'; roles: StaffRoleChange['roles'] }
        | ({ kind: 'override' } & StaffOverrideDraft),
    ) => {
      if (change.kind === 'roles') {
        return {
          kind: 'roles' as const,
          result: await staffPermissionService.previewRoles(id, change.roles),
        };
      }
      const { kind, ...draft } = change;
      return { kind, result: await staffPermissionService.previewOverride(id, draft) };
    },
  });
}

export function useSaveStaffPermissions(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: StaffOverrideChange | StaffRoleChange) =>
      'code' in change
        ? staffPermissionService.saveOverride(id, change)
        : userService.update(id, change),
    onSuccess: (_, change) =>
      Promise.all([
        ...('code' in change
          ? [queryClient.invalidateQueries({ queryKey: queryKeys.users.permissions(id) })]
          : [
              queryClient.invalidateQueries({ queryKey: queryKeys.users.lists() }),
              queryClient.invalidateQueries({ queryKey: queryKeys.users.detail(id) }),
            ]),
        queryClient.invalidateQueries({
          queryKey: queryKeys.auditLog.list({ entityType: 'USER', entityId: id }),
        }),
      ]),
  });
}
