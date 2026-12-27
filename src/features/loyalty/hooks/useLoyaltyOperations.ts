import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { staffPermissionService } from '@/features/users/services/staffPermissionService';
import { backendCode, forbidden, idPattern, LoyaltyIntentError } from '../lib/loyaltyModel';
import { canCommand, isManager, readSafeOperationsRecovery, safeRecovery, safeRevision, type SafeOperationsRecovery } from '../lib/loyaltyOperationsModel';
import { readLoyaltyPendingRecovery, sendLoyaltyIntent } from '../lib/loyaltyIntent';
import { loyaltyOperationsService } from '../services/loyaltyOperationsService';
import type { OperationsCommand, ReportFilter, ReportPageInput } from '../types/loyaltyOperations.types';
import type { PageInput } from '../types/loyalty.types';

export function operationsActor() {
  const user = useAuthStore.getState().user;
  return user?.id != null ? String(user.id) : user?.email ? 'email:' + user.email : null;
}

export function useOperationsActor() {
  return useAuthStore(({ user }) => user?.id != null ? String(user.id) : user?.email ? 'email:' + user.email : null);
}

const watch = {
  staleTime: 0, refetchOnMount: 'always' as const, refetchOnWindowFocus: 'always' as const,
  refetchInterval: 15_000, retry: false,
};

export function useOperationsCapabilities() {
  const actor = useOperationsActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'operations-capabilities'],
    queryFn: ({ signal }) => loyaltyOperationsService.capabilities(signal),
    enabled: actor !== null, ...watch,
  });
}

export function useOperationsList(ids: string[], enabled = true) {
  const actor = useOperationsActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'operations-list', ids],
    queryFn: ({ signal }) => loyaltyOperationsService.list(ids, signal),
    enabled: actor !== null && enabled && ids.length >= 1 && ids.length <= 100 && ids.every(id => idPattern.test(id)),
    ...watch,
  });
}

export function useRedemptionOperations(id: string, enabled = true) {
  const actor = useOperationsActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'operations-detail', id],
    queryFn: ({ signal }) => loyaltyOperationsService.get(id, signal),
    enabled: actor !== null && enabled && idPattern.test(id), ...watch,
  });
}

export function useEligibleAssignees(enabled: boolean) {
  const actor = useOperationsActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'operations-assignees'],
    queryFn: ({ signal }) => loyaltyOperationsService.assignees(signal),
    enabled: actor !== null && enabled, ...watch,
  });
}

export function useOperationsHistory(id: string, params: PageInput, enabled: boolean) {
  const actor = useOperationsActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'operations-history', id, params],
    queryFn: ({ signal }) => loyaltyOperationsService.history(id, params, signal),
    enabled: actor !== null && enabled && idPattern.test(id), ...watch,
  });
}

const operationKey = (id: string) => 'redemption:' + id + ':operations';

export function useOperationsRecovery(id: string) {
  const session = useStaffSessionPermissions({ refetchOnWindowFocus: true, refetchInterval: 15_000 });
  const actor = session.isSuccess && !session.isError && session.data.active ? session.data.userId : null;
  const [result, setResult] = useState<{ actor: string; id: string; value?: SafeOperationsRecovery; failed?: boolean }>();
  const [checkVersion, setCheckVersion] = useState(0);
  const check = useCallback(() => setCheckVersion(v => v + 1), []);

  useEffect(() => {
    window.addEventListener('storage', check);
    return () => window.removeEventListener('storage', check);
  }, [check]);

  useEffect(() => {
    if (!actor || !idPattern.test(id)) return;
    let active = true;
    void readLoyaltyPendingRecovery(actor, operationKey(id)).then(raw => {
      if (active) setResult({ actor, id, value: readSafeOperationsRecovery(raw), failed: raw !== undefined && !readSafeOperationsRecovery(raw) });
    }).catch(() => { if (active) setResult({ actor, id, failed: true }); });
    return () => { active = false; };
  }, [actor, id, checkVersion]);

  const current = result?.actor === actor && result.id === id ? result : undefined;
  return { pending: current?.value, verified: Boolean(current && !current.failed), failed: current?.failed === true,
    check, actor, session };
}

async function verifiedActor(sessionKey: string | null) {
  if (!sessionKey || operationsActor() !== sessionKey) throw new LoyaltyIntentError('Phiên đăng nhập đã đổi. Chưa gửi yêu cầu.');
  const own = await staffPermissionService.getOwn(new AbortController().signal);
  if (operationsActor() !== sessionKey || !own.active || !own.userId || !own.roles.includes(useAuthStore.getState().role ?? '')) {
    throw new LoyaltyIntentError('Chưa xác minh được quyền hiện tại. Chưa gửi yêu cầu.');
  }
  return own.userId;
}

export function useOperationsMutation(id: string) {
  const sessionKey = useOperationsActor();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['loyalty', sessionKey] });
  return useMutation({
    mutationFn: async (input: OperationsCommand) => {
      if (!safeRevision(input.body.revision)) throw new LoyaltyIntentError('Phiên bản không thể biểu diễn chính xác. Chưa gửi yêu cầu.');
      const actor = await verifiedActor(sessionKey);
      const cap = await loyaltyOperationsService.capabilities();
      if (operationsActor() !== sessionKey || !canCommand(cap, input, useAuthStore.getState().role)) {
        throw new LoyaltyIntentError('Quyền thao tác không còn hiệu lực. Chưa gửi yêu cầu.');
      }
      return sendLoyaltyIntent(actor, operationKey(id), input, key => {
        if (operationsActor() !== sessionKey || !canCommand(cap, input, useAuthStore.getState().role)) {
          throw new LoyaltyIntentError('Phiên hoặc quyền đã đổi. Chưa gửi yêu cầu.');
        }
        return input.kind === 'assignment'
          ? loyaltyOperationsService.assignment(id, input.body, key)
          : loyaltyOperationsService.preparation(id, input.body, key);
      }, safeRecovery(input));
    },
    retry: false,
    onSuccess: invalidate,
    onError: (error) => {
      if (forbidden(error) || ['CONCURRENT_MODIFICATION', 'LOYALTY_INVALID_TRANSITION', 'VALIDATION_ERROR'].includes(backendCode(error) ?? '')) void invalidate();
      else if (error instanceof LoyaltyIntentError) void queryClient.invalidateQueries({ queryKey: ['loyalty', sessionKey, 'operations-capabilities'] });
    },
  });
}

export function useReportSnapshot() {
  const actor = useOperationsActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (filter: ReportFilter) => {
      if (!isManager(useAuthStore.getState().role)) throw new LoyaltyIntentError('Không có quyền báo cáo.');
      await verifiedActor(actor);
      const cap = await loyaltyOperationsService.capabilities();
      if (operationsActor() !== actor || !cap.reportRead || !isManager(useAuthStore.getState().role)) {
        throw new LoyaltyIntentError('Quyền báo cáo không còn hiệu lực.');
      }
      const result = await loyaltyOperationsService.createSnapshot(filter);
      if (operationsActor() !== actor) throw new LoyaltyIntentError('Phiên đã đổi; kết quả không được lưu.');
      return result;
    },
    retry: false,
    onError: () => void queryClient.invalidateQueries({ queryKey: ['loyalty', actor, 'operations-capabilities'] }),
  });
}

export function useReportRows(token: string | undefined, params: ReportPageInput, enabled: boolean) {
  const actor = useOperationsActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'operations-report-rows', token, params],
    queryFn: ({ signal }) => loyaltyOperationsService.rows(token ?? '', params, signal),
    enabled: actor !== null && Boolean(token) && enabled,
    gcTime: 0, ...watch,
  });
}
