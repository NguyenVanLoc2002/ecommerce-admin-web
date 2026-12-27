import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';
import { queryKeys } from '@/constants/queryKeys';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import type { StaffPermissions } from '@/features/users/types/staffPermission.types';
import type { AuthUser } from '@/shared/types/auth.types';
import { sendLoyaltyIntent } from '../lib/loyaltyIntent';
import { forbidden, recordMissing, LoyaltyIntentError } from '../lib/loyaltyModel';
import { loyaltyService } from '../services/loyaltyService';
import type { PageInput, RedemptionListInput } from '../types/loyalty.types';

// Refresh returns a token with email in sub, not a UUID. Use the same session
// key as the shared authenticated permission query for read-cache isolation.
function sessionActorKey(user: AuthUser | null) {
  if (user?.id != null) return user.id;
  return user?.email ? `email:${user.email}` : null;
}

export function useLoyaltyActor() {
  return useAuthStore(({ user }) => {
    const key = sessionActorKey(user);
    return key == null ? null : String(key);
  });
}

const retryRead = (attempt: number, error: unknown) => attempt < 1 && !forbidden(error) && !recordMissing(error);

export function useLoyaltyCapabilities() {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'capabilities'],
    queryFn: ({ signal }) => loyaltyService.capabilities(signal),
    enabled: actor !== null,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 30_000,
    retry: false,
  });
}

export function usePrograms(params: PageInput) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'programs', params],
    queryFn: ({ signal }) => loyaltyService.programs(params, signal),
    enabled: actor !== null,
    retry: retryRead,
  });
}

export function useProgram(id: string | undefined) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'program', id],
    queryFn: ({ signal }) => loyaltyService.program(id ?? '', signal),
    enabled: actor !== null && Boolean(id),
    retry: retryRead,
  });
}

export function useRewards(params: PageInput) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'rewards', params],
    queryFn: ({ signal }) => loyaltyService.rewards(params, signal),
    enabled: actor !== null,
    retry: retryRead,
  });
}

export function useReward(id: string | undefined) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'reward', id],
    queryFn: ({ signal }) => loyaltyService.reward(id ?? '', signal),
    enabled: actor !== null && Boolean(id),
    retry: retryRead,
  });
}

export function useRedemptions(params: RedemptionListInput, enabled = true) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'redemptions', params],
    queryFn: ({ signal }) => loyaltyService.redemptions(params, signal),
    enabled: actor !== null && enabled,
    retry: retryRead,
    refetchInterval: 30_000,
  });
}

export function useRedemption(id: string | undefined) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'redemption', id],
    queryFn: ({ signal }) => loyaltyService.redemption(id ?? '', signal),
    enabled: actor !== null && Boolean(id),
    retry: retryRead,
    refetchInterval: 30_000,
  });
}

export function useRedemptionLedger(customerId: string, params: PageInput & { documentRef?: string }) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'redemption-ledger', customerId, params],
    queryFn: ({ signal }) => loyaltyService.ledger(customerId, params, signal),
    enabled: actor !== null,
    retry: retryRead,
    refetchInterval: 30_000,
  });
}

export function useLoyaltyMutation<Input, Output>(operation: string, request: (input: Input, key: string) => Promise<Output>) {
  const cacheActor = useLoyaltyActor();
  const sessionKey = useAuthStore(({ user }) => sessionActorKey(user));
  const own = useStaffSessionPermissions();
  // Use the authoritative current UUID, not the JWT email, to keep the
  // durable intent key stable both before and after token-only refresh.
  const actor = own.isSuccess && own.data.active ? own.data.userId : null;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => {
      if (!actor || sessionKey == null) {
        throw new LoyaltyIntentError('Chưa xác minh được người thao tác. Chưa gửi yêu cầu.');
      }
      return sendLoyaltyIntent(actor, operation, input, (key) => {
        const active = sessionActorKey(useAuthStore.getState().user);
        const ownState = queryClient.getQueryState<StaffPermissions>(queryKeys.users.sessionPermissions(sessionKey));
        if (active !== sessionKey || ownState?.status !== 'success'
          || !ownState.data?.active || ownState.data.userId !== actor) {
          throw new LoyaltyIntentError('Phiên đăng nhập đã đổi. Chưa gửi yêu cầu.');
        }
        return request(input, key);
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['loyalty', cacheActor] }),
    onError: (error) => {
      if (forbidden(error)) void queryClient.invalidateQueries({ queryKey: ['loyalty', cacheActor, 'capabilities'] });
    },
    retry: false,
  });
}
