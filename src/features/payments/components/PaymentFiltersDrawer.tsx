import { useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { paymentMethodLabel, paymentStatusLabel } from '../utils/paymentPresentation';
import type { PaymentStatus } from '@/shared/types/enums';
import type { PaymentFilterMethod, PaymentListParams } from '../types/payment.types';

const METHOD_OPTIONS = [
  { value: '', label: 'Tất cả phương thức' },
  ...(['COD', 'ONLINE', 'EXCHANGE'] as const).map((value) => ({ value, label: paymentMethodLabel(value) })),
];
const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  ...(['PENDING', 'INITIATED', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'CANCELLED'] as const)
    .map((value) => ({ value, label: paymentStatusLabel(value) })),
];

interface PaymentFiltersDrawerProps {
  open: boolean;
  onClose: () => void;
  filters: PaymentListParams;
  onApply: (updates: Partial<PaymentListParams>) => void;
  onReset: () => void;
}

export function PaymentFiltersDrawer({
  open,
  onClose,
  filters,
  onApply,
  onReset,
}: PaymentFiltersDrawerProps) {
  const [local, setLocal] = useState<Partial<PaymentListParams>>({});

  const merged = { ...filters, ...local };
  const invalidDateRange = Boolean(merged.dateFrom && merged.dateTo && merged.dateFrom > merged.dateTo);
  const close = () => { setLocal({}); onClose(); };

  const handleApply = () => {
    if (invalidDateRange) return;
    onApply(local);
    close();
  };

  const handleReset = () => {
    setLocal({});
    onReset();
    onClose();
  };

  const set = (updates: Partial<PaymentListParams>) =>
    setLocal((prev) => ({ ...prev, ...updates }));

  return (
    <Drawer
      open={open}
      onClose={close}
      title="Bộ lọc thanh toán"
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={handleReset}>
            Đặt lại
          </Button>
          <Button size="sm" disabled={invalidDateRange} onClick={handleApply}>
            Áp dụng
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700" htmlFor="payment-filter-method">Phương thức</label>
          <Select
            id="payment-filter-method"
            options={METHOD_OPTIONS}
            value={merged.method ?? ''}
            onChange={(e) =>
              set({ method: (e.target.value as PaymentFilterMethod) || undefined })
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700" htmlFor="payment-filter-status">Trạng thái thanh toán</label>
          <Select
            id="payment-filter-status"
            options={STATUS_OPTIONS}
            value={merged.status ?? ''}
            onChange={(e) =>
              set({ status: (e.target.value as PaymentStatus) || undefined })
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700" htmlFor="payment-filter-from">Từ ngày</label>
          <Input
            id="payment-filter-from"
            type="date"
            value={merged.dateFrom ?? ''}
            onChange={(e) => set({ dateFrom: e.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700" htmlFor="payment-filter-to">Đến ngày</label>
          <Input
            id="payment-filter-to"
            type="date"
            aria-invalid={invalidDateRange}
            aria-describedby={invalidDateRange ? "payment-filter-date-error" : undefined}
            value={merged.dateTo ?? ''}
            onChange={(e) => set({ dateTo: e.target.value || undefined })}
          />
        </div>
        {invalidDateRange && <p id="payment-filter-date-error" role="alert" className="text-sm text-danger-700">Ngày kết thúc phải từ ngày bắt đầu trở đi.</p>}
      </div>
    </Drawer>
  );
}
