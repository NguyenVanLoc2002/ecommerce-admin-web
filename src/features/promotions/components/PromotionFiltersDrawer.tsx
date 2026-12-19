import { useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { SoftDeleteState } from '@/shared/types/api.types';
import { ACTIVE_OPTIONS, SCOPE_LABELS } from '../lib/promotionPresentation';
import type { PromotionListParams } from '../types/promotion.types';

const scopeOptions = [{ value: '', label: 'Tất cả' }, ...Object.entries(SCOPE_LABELS).map(([value, label]) => ({ value, label }))];
const recordOptions = [
  { value: SoftDeleteState.ACTIVE, label: 'Chưa xóa' },
  { value: SoftDeleteState.DELETED, label: 'Đã xóa' },
  { value: SoftDeleteState.ALL, label: 'Tất cả' },
];

interface PromotionFiltersDrawerProps {
  onClose: () => void;
  filters: PromotionListParams;
  onApply: (updates: Partial<PromotionListParams>) => void;
  onReset: () => void;
}

export function PromotionFiltersDrawer({ onClose, filters, onApply, onReset }: PromotionFiltersDrawerProps) {
  const [local, setLocal] = useState<PromotionListParams>(filters);
  const set = (updates: Partial<PromotionListParams>) => setLocal((prior) => ({ ...prior, ...updates }));
  const rangeError = Boolean(local.dateFrom && local.dateTo && local.dateFrom > local.dateTo);
  const active = local.active === undefined ? '' : String(local.active);

  return (
    <Drawer open onClose={onClose} title="Bộ lọc khuyến mãi" size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" size="sm" onClick={() => { onReset(); onClose(); }}>Đặt lại</Button>
          <Button type="submit" form="promotion-filter-form" size="sm" disabled={rangeError}>Áp dụng</Button>
        </>
      }>
      <form id="promotion-filter-form" className="space-y-4 text-sm" onSubmit={(event) => {
        event.preventDefault();
        if (!rangeError) {
          onApply({ ...local, name: local.name?.trim() || undefined });
          onClose();
        }
      }}>
        <label className="block space-y-1"><span className="font-medium">Tên khuyến mãi</span>
          <Input placeholder="Tìm tên khuyến mãi" value={local.name ?? ''} onChange={(event) => set({ name: event.target.value || undefined })} />
        </label>
        <label className="block space-y-1"><span className="font-medium">Phạm vi</span>
          <Select options={scopeOptions} value={local.scope ?? ''} onChange={(event) => set({ scope: event.target.value || undefined })} />
        </label>
        <label className="block space-y-1"><span className="font-medium">Bật/tắt</span>
          <Select options={ACTIVE_OPTIONS} value={active}
            onChange={(event) => set({ active: event.target.value ? event.target.value === 'true' : undefined })} />
        </label>
        <fieldset className="space-y-3">
          <legend className="font-medium">Thời gian hiệu lực (theo ngày máy chủ)</legend>
          <label className="block space-y-1"><span>Bắt đầu từ ngày</span>
            <Input type="date" value={local.dateFrom ?? ''} onChange={(event) => set({ dateFrom: event.target.value || undefined })} />
          </label>
          <label className="block space-y-1"><span>Kết thúc đến ngày</span>
            <Input type="date" error={rangeError} aria-describedby={rangeError ? 'promotion-filter-date-error' : undefined}
              value={local.dateTo ?? ''} onChange={(event) => set({ dateTo: event.target.value || undefined })} />
          </label>
          {rangeError && <p id="promotion-filter-date-error" role="alert" className="text-xs text-danger-700">Ngày kết thúc không được trước ngày bắt đầu.</p>}
        </fieldset>
        <label className="block space-y-1"><span className="font-medium">Bản ghi</span>
          <Select value={local.deletedState ?? SoftDeleteState.ACTIVE} options={recordOptions}
            onChange={(event) => set({ deletedState: event.target.value as SoftDeleteState })} />
        </label>
      </form>
    </Drawer>
  );
}
