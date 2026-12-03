import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { inventoryService } from '../services/inventoryService';

export function isReservationForbidden(error: unknown) {
  return error instanceof AppError && error.code === 'FORBIDDEN';
}

export function useReservationAccess() {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.accessToken);
  const actor = user?.email ?? user?.id?.toString() ?? null;
  const query = useQuery({
    queryKey: queryKeys.inventory.reservationAccess(actor),
    queryFn: async ({ signal }) => {
      try {
        return await inventoryService.getReservationAccess(signal);
      } catch (error) {
        if (isReservationForbidden(error)) return null;
        throw error;
      }
    },
    enabled: Boolean(token && actor),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  return { ...query, actor };
}
