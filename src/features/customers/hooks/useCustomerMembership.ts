import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { useAuthStore } from '@/shared/stores/authStore';
import { membershipService } from '../services/membershipService';
import type {
  AdjustmentEvidence,
  AdjustmentInput,
  MembershipLedgerParams,
} from '../types/membership.types';

const historyKey = (id: string) =>
  [...queryKeys.customers.detail(id), 'membership-ledger'] as const;
const adjustmentsKey = (id: string) =>
  [...queryKeys.customers.detail(id), 'membership-adjustments'] as const;

export const firstMembershipPage = { page: 0, size: 20 };

export function useMembershipHistory(id: string, params: MembershipLedgerParams, enabled = true) {
  const actor = useAuthStore((state) => state.user?.id ?? null);
  return useQuery({
    queryKey: [...historyKey(id), actor, params],
    queryFn: ({ signal }) => membershipService.history(id, params, signal),
    enabled,
    retry: false,
  });
}

export function useMembershipAdjustments(id: string, page: number, size: number) {
  const actor = useAuthStore((state) => state.user?.id ?? null);
  return useQuery({
    queryKey: [...adjustmentsKey(id), actor, page, size],
    queryFn: ({ signal }) => membershipService.adjustments(id, page, size, signal),
    retry: false,
  });
}

export function useMembershipRedemption(customerId: string, id: string) {
  const actor = useAuthStore((state) => state.user?.id ?? null);
  return useQuery({
    queryKey: [...queryKeys.customers.detail(customerId), 'membership-redemption', actor, id],
    queryFn: ({ signal }) => membershipService.redemption(id, signal),
    retry: false,
  });
}

export type AdjustmentCommand =
  | { action: 'propose'; body: AdjustmentInput; key: string }
  | { action: 'approve'; id: string; body: AdjustmentEvidence; key: string };

export function useMembershipAdjustmentCommand(customerId: string) {
  const client = useQueryClient();
  const refreshAdjustments = () =>
    client.invalidateQueries({ queryKey: adjustmentsKey(customerId) });

  return useMutation({
    mutationFn: (command: AdjustmentCommand) =>
      command.action === 'propose'
        ? membershipService.propose(customerId, command.body, command.key)
        : membershipService.approve(customerId, command.id, command.body, command.key),
    retry: false,
    onSuccess: (_, command) =>
      command.action === 'propose'
        ? refreshAdjustments()
        : Promise.all([
            client.invalidateQueries({ queryKey: queryKeys.customers.detail(customerId) }),
            client.invalidateQueries({ queryKey: queryKeys.customers.lists() }),
          ]).then(() => undefined),
    onError: (error) => {
      if (
        error instanceof AppError &&
        ['LOYALTY_INVALID_TRANSITION', 'NOT_FOUND', 'CUSTOMER_NOT_FOUND', 'FORBIDDEN'].includes(error.code)
      ) {
        void refreshAdjustments();
      }
    },
  });
}
