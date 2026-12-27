import { useEffect, useId, useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { invoiceStatusLabels } from './invoiceDisplay';
import type { InvoiceStatus } from '@/shared/types/enums';
import type { InvoiceListParams } from '../types/invoice.types';

const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  ...Object.entries(invoiceStatusLabels).map(([value, label]) => ({ value, label })),
];

interface InvoiceFiltersDrawerProps {
  open: boolean;
  onClose: () => void;
  filters: InvoiceListParams;
  onApply: (updates: Partial<InvoiceListParams>) => void;
  onReset: () => void;
}

export function InvoiceFiltersDrawer({
  open,
  onClose,
  filters,
  onApply,
  onReset,
}: InvoiceFiltersDrawerProps) {
  const uid = useId();
  const [local, setLocal] = useState<Partial<InvoiceListParams>>({});
  const merged = { ...filters, ...local };

  useEffect(() => {
    if (!open) {
      setLocal({});
      return;
    }

    setLocal({
      invoiceCode: filters.invoiceCode,
      orderCode: filters.orderCode,
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    });
  }, [
    filters.dateFrom,
    filters.dateTo,
    filters.invoiceCode,
    filters.orderCode,
    filters.status,
    open,
  ]);

  const set = (updates: Partial<InvoiceListParams>) =>
    setLocal((prev) => ({ ...prev, ...updates }));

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

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Lọc hóa đơn"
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
          <label htmlFor={uid + "-code"} className="text-sm font-medium text-gray-700">Mã hóa đơn</label>
          <Input id={uid + "-code"}
            value={merged.invoiceCode ?? ''}
            onChange={(e) => set({ invoiceCode: e.target.value || undefined })}
            placeholder="Nhập mã hóa đơn"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-order"} className="text-sm font-medium text-gray-700">Mã đơn</label>
          <Input id={uid + "-order"}
            value={merged.orderCode ?? ''}
            onChange={(e) => set({ orderCode: e.target.value || undefined })}
            placeholder="Nhập mã đơn"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={uid + "-status"} className="text-sm font-medium text-gray-700">Trạng thái hóa đơn</label>
          <Select id={uid + "-status"}
            options={STATUS_OPTIONS}
            value={merged.status ?? ''}
            onChange={(e) => set({ status: (e.target.value as InvoiceStatus) || undefined })}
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
