import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { isConcurrencyErrorCode } from '@/shared/utils/adminPhase3Errors';
import { shipmentService } from '../services/shipmentService';
import type { CreateShipmentRequest } from '../types/shipment.types';

export function useCreateShipment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateShipmentRequest) => shipmentService.create(request),
    onSuccess: (shipment, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.detail(shipment.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.lists() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.byOrder(variables.orderId) });
      // A persisted shipment changes booking eligibility even if the order is still processing.
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.orders() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.orderReference(variables.orderId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(variables.orderId) });
    },
    onError: (error, variables) => {
      if (!(error instanceof AppError)) {
        return;
      }

      if (error.code === 'SHIPMENT_ALREADY_EXISTS' || error.code === 'ORDER_STATUS_INVALID' || isConcurrencyErrorCode(error.code)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.all });
        void queryClient.invalidateQueries({ queryKey: queryKeys.shipments.byOrder(variables.orderId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
        void queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(variables.orderId) });
      }
    },
  });
}
