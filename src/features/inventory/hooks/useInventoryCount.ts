import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { inventoryExcelService } from '../services/inventoryExcelService';
import type { InventoryCountJob } from '../types/inventoryExcel.types';

export function useInventoryCountJob(
  actor: string | number | null | undefined,
  batchId: string | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['inventory-count-job', actor, batchId],
    queryFn: batchId
      ? ({ signal }) => inventoryExcelService.getCountJob(batchId, signal)
      : skipToken,
    enabled,
    retry: false,
    refetchInterval: ({ state }) =>
      state.status === 'success' && state.data?.status === 'QUEUED' ? 1500 : false,
  });
}

export function useInventoryCountRows(
  actor: string | number | null | undefined,
  job: InventoryCountJob,
  page: number,
  size: number,
) {
  return useQuery({
    queryKey: [
      'inventory-count-rows',
      actor,
      job.batchId,
      job.previewToken,
      job.status,
      page,
      size,
    ],
    queryFn: ({ signal }) => inventoryExcelService.getCountRows(job.batchId, page, size, signal),
    retry: false,
  });
}

export function useInventoryCountActions(actor: string | number | null | undefined) {
  const queryClient = useQueryClient();
  const refreshStock = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
  };
  const cacheJob = (job: InventoryCountJob) => {
    const queryKey = ['inventory-count-job', actor, job.batchId];
    void queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData(queryKey, job);
  };
  const upload = useMutation({
    mutationFn: inventoryExcelService.uploadCount,
    onSuccess: cacheJob,
  });
  const commit = useMutation({
    mutationFn: inventoryExcelService.commitCount,
    onSuccess: cacheJob,
    onSettled: refreshStock,
  });
  const download = useMutation({ mutationFn: inventoryExcelService.downloadCountResult });

  return { upload, commit, download };
}
