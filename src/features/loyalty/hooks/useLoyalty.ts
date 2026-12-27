import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';
import { sendLoyaltyIntent } from '../lib/loyaltyIntent';
import { forbidden, recordMissing, LoyaltyIntentError } from '../lib/loyaltyModel';
import { loyaltyService } from '../services/loyaltyService';
import type { PageInput, RedemptionListInput } from '../types/loyalty.types';

export function useLoyaltyActor() {
  return useAuthStore((s) => s.user?.id != null ? String(s.user.id) : null);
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
    retry: retryRead,
  });
}

export function useProgram(id: string | undefined) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'program', id],
    queryFn: ({ signal }) => loyaltyService.program(id ?? '', signal),
    enabled: Boolean(id),
    retry: retryRead,
  });
}

export function useRewards(params: PageInput) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'rewards', params],
    queryFn: ({ signal }) => loyaltyService.rewards(params, signal),
    retry: retryRead,
  });
}

export function useReward(id: string | undefined) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'reward', id],
    queryFn: ({ signal }) => loyaltyService.reward(id ?? '', signal),
    enabled: Boolean(id),
    retry: retryRead,
  });
}

export function useRedemptions(params: RedemptionListInput, enabled = true) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'redemptions', params],
    queryFn: ({ signal }) => loyaltyService.redemptions(params, signal),
    enabled,
    retry: retryRead,
    refetchInterval: 30_000,
  });
}

export function useRedemption(id: string | undefined) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'redemption', id],
    queryFn: ({ signal }) => loyaltyService.redemption(id ?? '', signal),
    enabled: Boolean(id),
    retry: retryRead,
    refetchInterval: 30_000,
  });
}

export function useRedemptionLedger(customerId: string, params: PageInput & { documentRef?: string }) {
  const actor = useLoyaltyActor();
  return useQuery({
    queryKey: ['loyalty', actor, 'redemption-ledger', customerId, params],
    queryFn: ({ signal }) => loyaltyService.ledger(customerId, params, signal),
    retry: retryRead,
    refetchInterval: 30_000,
  });
}

export function useLoyaltyMutation<Input, Output>(operation: string, request: (input: Input, key: string) => Promise<Output>) {
  const actor = useLoyaltyActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => sendLoyaltyIntent(actor ?? '', operation, input, (key) => {
      const active = useAuthStore.getState().user?.id;
      if (active == null || String(active) !== actor) {
        throw new LoyaltyIntentError('Phiên đăng nhập đã đổi. Chưa gửi yêu cầu.');
      }
      return request(input, key);
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['loyalty', actor] }),
    onError: (error) => {
      if (forbidden(error)) void queryClient.invalidateQueries({ queryKey: ['loyalty', actor, 'capabilities'] });
    },
    retry: false,
  });
}
