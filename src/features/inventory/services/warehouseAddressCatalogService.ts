import { apiClient } from '@/shared/lib/axios';

export interface AddressCatalogEntry {
  code: string;
  name: string;
}

export const warehouseAddressCatalogService = {
  getProvinces: () => apiClient.get<AddressCatalogEntry[]>('/locations/provinces'),
  getWards: (provinceCode: string) =>
    apiClient.get<AddressCatalogEntry[]>(
      `/locations/provinces/${encodeURIComponent(provinceCode)}/wards`,
    ),
};
