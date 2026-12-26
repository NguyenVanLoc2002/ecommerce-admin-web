import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { exceptionService } from './exceptionService';

export const exceptionKey = (actor: string) => ['shipping-exceptions', actor];
export function isExceptionDenied(error: unknown) {
  return (
    error instanceof AppError &&
    ['FORBIDDEN', 'NOT_FOUND', 'SHIPMENT_EXCEPTION_NOT_FOUND'].includes(error.code)
  );
}
export function useExceptionAccess() {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.accessToken);
  const actor = String(user?.id ?? user?.email ?? '');
  const key = useMemo(() => exceptionKey(actor), [actor]);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...key, 'capabilities'],
    queryFn: async () => {
      try {
        return await exceptionService.capabilities();
      } catch (error) {
        if (isExceptionDenied(error)) return { canRead: false, canManage: false, canClose: false };
        throw error;
      }
    },
    enabled: Boolean(actor && token),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const canRead = query.isSuccess && query.data?.canRead === true;
  const denied = query.isError || (query.isSuccess && !canRead);
  useEffect(() => {
    if (denied)
      client.removeQueries({
        queryKey: exceptionKey(actor),
        predicate: (query) => query.queryKey[2] !== 'capabilities',
      });
  }, [actor, client, denied]);
  return { ...query, actor, key, canRead };
}
