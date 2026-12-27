import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { refundCaseService } from './refundCaseService';

const emptyCapabilities = {
  enabled: false,
  canRead: false,
  canRequest: false,
  canApprove: false,
  canExecute: false,
  canVerify: false,
};
export const refundCaseKey = (actor: string) => ['refund-cases', actor] as const;
export function isRefundCaseDenied(error: unknown) {
  return (
    error instanceof AppError &&
    ['FORBIDDEN', 'NOT_FOUND', 'REFUND_CASE_NOT_FOUND'].includes(error.code)
  );
}
export function useRefundCaseAccess() {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.accessToken);
  const actor = String(user?.id ?? '');
  const role = useAuthStore((state) => state.role);
  const admin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const session = useStaffSessionPermissions({
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
    enabled: admin,
  });
  const validRead = (data: typeof session.data) =>
    data?.active === true &&
    Array.isArray(data.permissions) &&
    data.permissions.some(
      (permission) =>
        permission.code === 'payment.refund.cases.read' && permission.allowed === true,
    );
  const sessionRead = Boolean(admin && session.isSuccess && validRead(session.data));
  const key = useMemo(() => refundCaseKey(actor), [actor]);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...key, 'capabilities'],
    queryFn: async ({ signal }) => {
      try {
        return await refundCaseService.capabilities(signal);
      } catch (error) {
        if (isRefundCaseDenied(error)) return emptyCapabilities;
        throw error;
      }
    },
    enabled: Boolean(actor && token && sessionRead),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const canRead = Boolean(
    sessionRead &&
    query.isSuccess &&
    query.data?.canRead &&
    (!query.isFetching || query.isFetchedAfterMount),
  );
  useEffect(() => {
    if (
      !sessionRead ||
      session.isError ||
      query.isError ||
      (query.isSuccess && !query.data.canRead)
    ) {
      client.removeQueries({
        queryKey: key,
        predicate: (entry) => entry.queryKey[2] !== 'capabilities',
      });
    }
  }, [sessionRead, session.isError, query.isError, query.isSuccess, query.data, client, key]);
  const refetch = async () => {
    const current = await session.refetch();
    if (current.isError || !validRead(current.data))
      return { data: emptyCapabilities, isError: current.isError };
    return query.refetch();
  };
  return {
    ...query,
    isPending: admin && (session.isPending || (sessionRead && query.isPending)),
    isError: session.isError || (sessionRead && query.isError),
    isFetching: session.isFetching || query.isFetching,
    isFetchedAfterMount: session.isFetchedAfterMount && (!sessionRead || query.isFetchedAfterMount),
    actor,
    key,
    canRead,
    admin,
    refetch,
  };
}
