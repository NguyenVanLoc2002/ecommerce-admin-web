import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { inventoryService } from '../services/inventoryService';
import type { ReservationAccess, ReservationParams } from '../types/inventory.types';
import { isReservationForbidden } from './useReservationAccess';

export function useReservations(
  params: ReservationParams,
  actor: string | null,
  access: ReservationAccess | null,
) {
  const scope = access?.global ? 'global' : (access?.warehouseIds.slice().sort() ?? null);
  return useQuery({
    queryKey: queryKeys.inventory.reservations(actor, scope, params),
    queryFn: async ({ signal }) => {
      try {
        return await inventoryService.getReservations(params, signal);
      } catch (error) {
        if (isReservationForbidden(error)) return null;
        throw error;
      }
    },
    enabled: actor !== null && access !== null,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  });
}
