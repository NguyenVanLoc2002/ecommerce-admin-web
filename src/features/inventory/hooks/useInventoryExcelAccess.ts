import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';
import { inventoryExcelService } from '../services/inventoryExcelService';
import { getInventoryExcelActor } from '../utils/inventoryExcel';

export function useInventoryExcelAccess(enabled: boolean) {
  const actor = useAuthStore((state) => getInventoryExcelActor(state.user));
  const access = useQuery({
    queryKey: ['inventory-excel-access', actor],
    queryFn: ({ signal }) => inventoryExcelService.getPermissions(signal),
    enabled: enabled && !!actor,
    retry: false,
  });
  const permissions = access.isSuccess && access.data.active ? access.data.permissions : [];
  return {
    actor,
    canReadInventory: permissions.some(({ code, allowed }) => code === 'inventory.read' && allowed),
    canReadProducts: permissions.some(({ code, allowed }) => code === 'product.read' && allowed),
    canExport: permissions.some(({ code, allowed }) => code === 'inventory.export' && allowed),
    canImport: permissions.some(({ code, allowed }) => code === 'inventory.write' && allowed),
    canWriteWarehouse: permissions.some(({ code, allowed }) => code === 'warehouse.write' && allowed),
    checkingAccess: access.isPending,
    accessError: access.isError,
    refreshAccess: access.refetch,
  };
}
