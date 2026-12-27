import type { AxiosResponse } from 'axios';
import { apiClient, requestBlob } from '@/shared/lib/axios';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type {
  InventoryCountJob,
  InventoryCountLine,
  InventoryExport,
  InventoryExportRequest,
  InventoryPermissions,
  InventoryWorkbook,
} from '../types/inventoryExcel.types';

const STOCK = '/admin/inventories';
const COUNT_IMPORTS = `${STOCK}/count-imports`;

function getWorkbook(response: AxiosResponse<Blob>, fallback: string): InventoryWorkbook {
  const disposition: unknown = response.headers['content-disposition'];
  const filename =
    typeof disposition === 'string'
      ? /(?:^|;)\s*filename="?([\w.-]+\.xlsx)"?(?:;|$)/i.exec(disposition)?.[1]
      : undefined;
  return { blob: response.data, filename: filename ?? fallback };
}

function readCount(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

export const inventoryExcelService = {
  getPermissions: (signal?: AbortSignal) =>
    apiClient.get<InventoryPermissions>('/admin/permissions/me', { signal }),

  exportWorkbook: async (request: InventoryExportRequest): Promise<InventoryExport> => {
    const response = await requestBlob({ method: 'POST', url: `${STOCK}/export`, data: request });
    return {
      ...getWorkbook(response, 'inventory-count.xlsx'),
      rowCount: readCount(response.headers['x-inventory-row-count']),
      warehouseCount: readCount(response.headers['x-inventory-warehouse-count']),
    };
  },

  uploadCount: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post<InventoryCountJob>(COUNT_IMPORTS, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  getCountJob: (batchId: string, signal?: AbortSignal) =>
    apiClient.get<InventoryCountJob>(`${COUNT_IMPORTS}/${batchId}`, { signal }),

  getCountRows: (batchId: string, page: number, size: number, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<InventoryCountLine>>(`${COUNT_IMPORTS}/${batchId}/rows`, {
      params: { page, size },
      signal,
    }),

  commitCount: ({ batchId, previewToken }: InventoryCountJob) =>
    apiClient.post<InventoryCountJob>(`${COUNT_IMPORTS}/${batchId}/commit`, { previewToken }),

  downloadCountResult: async (batchId: string) => {
    const response = await requestBlob({
      method: 'GET',
      url: `${COUNT_IMPORTS}/${batchId}/result`,
    });
    return getWorkbook(response, 'inventory-count-result.xlsx');
  },
};
