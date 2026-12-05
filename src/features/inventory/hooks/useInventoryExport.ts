import { useMutation } from '@tanstack/react-query';
import { inventoryExcelService } from '../services/inventoryExcelService';

export function useInventoryExport() {
  return useMutation({ mutationFn: inventoryExcelService.exportWorkbook });
}
