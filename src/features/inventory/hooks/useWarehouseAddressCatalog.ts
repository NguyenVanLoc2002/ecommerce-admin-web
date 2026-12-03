import { useQuery } from '@tanstack/react-query';
import { warehouseAddressCatalogService } from '../services/warehouseAddressCatalogService';

const CATALOG_STALE_TIME = 5 * 60_000;

export function useWarehouseAddressCatalog(open: boolean, provinceCode: string) {
  const provinces = useQuery({
    queryKey: ['warehouse-address-catalog', 'provinces'],
    queryFn: warehouseAddressCatalogService.getProvinces,
    enabled: open,
    staleTime: CATALOG_STALE_TIME,
    retry: false,
  });
  const wards = useQuery({
    queryKey: ['warehouse-address-catalog', 'wards', provinceCode],
    queryFn: () => warehouseAddressCatalogService.getWards(provinceCode),
    enabled: open && Boolean(provinceCode),
    staleTime: CATALOG_STALE_TIME,
    retry: false,
  });
  return { provinces, wards };
}
