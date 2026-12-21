import { useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Select, type SelectOption } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { AuditAction } from '@/shared/types/enums';
import { auditLabel } from '../auditLabels';
import type { AuditLogListParams } from '../types/auditLog.types';

const ACTION_OPTIONS: SelectOption[] = [
  { value: '', label: 'Tất cả thao tác' },
  ...Object.values(AuditAction).map((value) => ({
    value,
    label: auditLabel(value),
  })),
];

const ENTITY_TYPE_OPTIONS = [
  { value: '', label: 'Tất cả đối tượng' },
  { value: 'ORDER', label: 'Đơn hàng' },
  { value: 'PRODUCT', label: 'Sản phẩm' },
  { value: 'STOCK', label: 'Tồn kho' },
  { value: 'VOUCHER', label: 'Phiếu giảm giá' },
  { value: 'PAYMENT', label: 'Thanh toán' },
  { value: 'REVIEW', label: 'Đánh giá' },
  { value: 'USER', label: 'Nhân viên' },
];

interface AuditLogFiltersProps {
  open: boolean;
  onClose: () => void;
  filters: AuditLogListParams;
  onApply: (updates: Partial<AuditLogListParams>) => void;
  onReset: () => void;
}

export function AuditLogFilters({
  open,
  onClose,
  filters,
  onApply,
  onReset,
}: AuditLogFiltersProps) {
  const [local, setLocal] = useState<Partial<AuditLogListParams>>({});

  const merged = { ...filters, ...local };

  const set = (updates: Partial<AuditLogListParams>) =>
    setLocal((previous) => ({ ...previous, ...updates }));

  const setAndApply = (updates: Partial<AuditLogListParams>) => {
    set(updates);
    onApply(updates);
  };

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
      title="Lọc nhật ký thao tác"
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
          <label className="text-sm font-medium text-gray-700">Thao tác</label>
          <Select
            options={ACTION_OPTIONS}
            value={merged.action ?? ''}
            onChange={(event) =>
              setAndApply({
                action: (event.target.value as AuditLogListParams['action']) || undefined,
              })
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Loại đối tượng</label>
          <Select
            options={ENTITY_TYPE_OPTIONS}
            value={merged.entityType ?? ''}
            onChange={(event) => setAndApply({ entityType: event.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Mã đối tượng</label>
          <Input
            type="text"
            value={merged.entityId ?? ''}
            onChange={(event) => set({ entityId: event.target.value || undefined })}
            placeholder="UUID"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Người thực hiện</label>
          <Input
            type="text"
            value={merged.actor ?? ''}
            onChange={(event) => set({ actor: event.target.value || undefined })}
            placeholder="Tên tài khoản hoặc email"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Từ ngày</label>
          <Input
            type="date"
            value={merged.fromDate ?? ''}
            onChange={(event) => set({ fromDate: event.target.value || undefined })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Đến ngày</label>
          <Input
            type="date"
            value={merged.toDate ?? ''}
            onChange={(event) => set({ toDate: event.target.value || undefined })}
          />
        </div>
      </div>
    </Drawer>
  );
}
