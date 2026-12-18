import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { queryKeys } from '@/constants/queryKeys';
import { inventoryService } from '../services/inventoryService';
import type { InventoryStock, Warehouse } from '../types/inventory.types';

interface ReservationVariantPickerProps {
  actor?: string | null;
  warehouses: Pick<Warehouse, 'id' | 'name'>[];
  globalAccess: boolean;
  warehouseId?: string;
  onChoose: (row: InventoryStock) => void;
  onClose: () => void;
}

export function ReservationVariantPicker({
  actor, warehouses, globalAccess, warehouseId, onChoose, onClose,
}: ReservationVariantPickerProps) {
  const id = useId();
  const [term, setTerm] = useState('');
  const [scope, setScope] = useState(
    warehouses.some((warehouse) => warehouse.id === warehouseId)
      ? warehouseId ?? ''
      : !globalAccess && warehouses.length === 1 ? warehouses[0].id : '',
  );
  const keyword = useDebounce(term.trim(), 300);
  const scopedWarehouse = warehouses.some(({ id }) => id === scope) ? scope : '';
  const eligible = globalAccess || Boolean(scopedWarehouse);
  const ready = eligible && keyword.length >= 2;
  const search = useQuery({
    queryKey: [...queryKeys.inventory.all, 'reservation-variant-picker', actor, scopedWarehouse, keyword],
    queryFn: () => inventoryService.getStock({
      keyword,
      warehouseId: scopedWarehouse || undefined,
      page: 0,
      size: 20,
      sort: 'updatedAt,desc',
    }),
    enabled: Boolean(actor && ready),
    retry: false,
    gcTime: 0,
  });
  const variants = new Map<string, InventoryStock>();
  for (const row of search.data?.items ?? []) {
    if ((!scopedWarehouse || row.warehouseId === scopedWarehouse) && !variants.has(row.variantId)) {
      variants.set(row.variantId, row);
    }
  }

  return (
    <Drawer open onClose={onClose} title="Tìm biến thể / SKU" description="Chọn một biến thể từ dữ liệu tồn kho để lọc bản ghi giữ tồn.">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-warehouse`} className="text-sm font-medium text-gray-700">Kho để tìm biến thể</label>
          <Select
            id={`${id}-warehouse`}
            value={scopedWarehouse}
            onChange={(event) => setScope(event.target.value)}
            options={[
              { value: '', label: globalAccess ? 'Tất cả kho' : 'Chọn kho được phép xem…' },
              ...warehouses.map(({ id, name }) => ({ value: id, label: name })),
            ]}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-keyword`} className="text-sm font-medium text-gray-700">SKU, tên biến thể hoặc sản phẩm</label>
          <Input
            id={`${id}-keyword`}
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Ví dụ: SKU-001"
            disabled={!eligible}
          />
        </div>
        {!eligible ? <p className="text-sm text-gray-600">Chọn kho trong phạm vi được cấp quyền trước khi tìm.</p>
          : !ready ? <p className="text-sm text-gray-600">Nhập ít nhất hai ký tự để tìm.</p>
            : term.trim() !== keyword || search.isFetching ? <p role="status" className="text-sm text-gray-600">Đang tìm biến thể…</p>
              : search.isError ? (
                <div className="space-y-2">
                  <p role="alert" className="text-sm text-danger-700">Không thể tìm biến thể trong kho đã chọn.</p>
                  <Button variant="secondary" size="sm" onClick={() => void search.refetch()}>Thử lại</Button>
                </div>
              ) : variants.size === 0 ? <p role="status" className="text-sm text-gray-600">Không tìm thấy biến thể phù hợp.</p>
                : (
                  <div className="space-y-2">
                    <ul className="divide-y rounded-md border border-line">
                      {[...variants.values()].map((row) => (
                        <li key={row.variantId}>
                          <button
                            type="button"
                            onClick={() => onChoose(row)}
                            className="flex w-full flex-col gap-1 rounded px-3 py-2 text-left text-sm hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
                          >
                            <span className="break-all font-mono font-medium text-gray-900">{row.sku || row.variantId}</span>
                            <span className="break-words text-gray-600">{[row.productName, row.variantName].filter(Boolean).join(' · ')}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {search.data?.hasNext && <p className="text-xs text-gray-600">Còn kết quả. Hãy nhập SKU hoặc tên cụ thể hơn.</p>}
                  </div>
                )}
      </div>
    </Drawer>
  );
}
