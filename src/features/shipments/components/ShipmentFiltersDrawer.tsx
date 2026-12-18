import { useId, useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { useShipmentCarrierOptions } from '../hooks/useShipmentCarrierOptions';
import { shipmentStatusLabels } from '../utils/shipmentDisplay';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { ShipmentStatus } from '@/shared/types/enums';
import type { ShipmentListParams } from '../types/shipment.types';

const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  ...Object.entries(shipmentStatusLabels).map(([value, label]) => ({ value, label })),
];

interface ShipmentFiltersDrawerProps {
  open: boolean;
  canReadCarrier: boolean;
  onClose: () => void;
  filters: ShipmentListParams;
  onApply: (updates: Partial<ShipmentListParams>) => void;
  onReset: () => void;
}

export function ShipmentFiltersDrawer({
  open,
  canReadCarrier,
  onClose,
  filters,
  onApply,
  onReset,
}: ShipmentFiltersDrawerProps) {
  const [local, setLocal] = useState<Partial<ShipmentListParams>>({});
  const uid = useId();
  const { data: carrierOptionsData } = useShipmentCarrierOptions(open && canReadCarrier);

  const merged = { ...filters, ...local };

  const handleApply = () => {
    onApply(local);
    setLocal({});
    onClose();
  };

  const handleReset = () => {
    setLocal({});
    onReset();
    onClose();
  };

  const set = (updates: Partial<ShipmentListParams>) =>
    setLocal((prev) => ({ ...prev, ...updates }));

  return (
    <Drawer
      open={open}
      onClose={() => { setLocal({}); onClose(); }}
      title="Lọc vận đơn"
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={handleReset}>
            Đặt lại
          </Button>
          <Button size="sm" onClick={handleApply}>
            Áp dụng
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-status"} className="text-sm font-medium text-gray-700">Trạng thái vận đơn</label>
          <Select id={uid + "-status"}
            options={STATUS_OPTIONS}
            value={merged.status ?? ''}
            onChange={(e) =>
              set({ status: (e.target.value as ShipmentStatus) || undefined })
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-order"} className="text-sm font-medium text-gray-700">Mã đơn</label>
          <Input id={uid + "-order"}
            type="text"
            placeholder="Ví dụ LOC-10478"
            value={merged.orderCode ?? ''}
            onChange={(e) => set({ orderCode: e.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-carrier"} className="text-sm font-medium text-gray-700">Tên đơn vị vận chuyển</label>
          <Input id={uid + "-carrier"}
            type="text"
            placeholder="Ví dụ GHTK"
            value={merged.carrier ?? ''}
            onChange={(e) => set({ carrier: e.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-carrierId"} className="text-sm font-medium text-gray-700">Đơn vị đã cấu hình</label>
          <Select id={uid + "-carrierId"} disabled={!canReadCarrier}
            options={[
              { value: '', label: 'Tất cả đơn vị' },
              ...(carrierOptionsData?.items ?? []).map((carrier) => ({
                value: carrier.id,
                label: `${carrier.name} (${formatEnumLabel(carrier.providerType)})`,
              })),
            ]}
            value={merged.carrierId ?? ''}
            onChange={(e) => set({ carrierId: e.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-from"} className="text-sm font-medium text-gray-700">Tạo từ ngày</label>
          <Input id={uid + "-from"}
            type="date"
            value={merged.dateFrom ?? ''}
            onChange={(e) => set({ dateFrom: e.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-to"} className="text-sm font-medium text-gray-700">Tạo đến ngày</label>
          <Input id={uid + "-to"}
            type="date"
            value={merged.dateTo ?? ''}
            onChange={(e) => set({ dateTo: e.target.value || undefined })}
          />
        </div>
      </div>
    </Drawer>
  );
}
