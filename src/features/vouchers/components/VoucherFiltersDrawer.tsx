import { useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import type { VoucherListParams } from '../types/voucher.types';
import { SoftDeleteState } from '@/shared/types/api.types';
import { formatVoucherDay, parseVoucherDay, VOUCHER_ACTIVE_OPTIONS } from '../lib/voucherModel';
import { VoucherDateInput } from './VoucherDateInput';
import { useVoucherPromotionOptions } from '../hooks/useVoucherPromotionOptions';

const RECORD_OPTIONS = [
  { value: SoftDeleteState.ACTIVE, label: 'Chưa xóa' },
  { value: SoftDeleteState.DELETED, label: 'Đã xóa' },
  { value: SoftDeleteState.ALL, label: 'Tất cả' },
];
const UUID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

interface VoucherFiltersDrawerProps {
  canReadPromotion: boolean;
  onClose: () => void;
  filters: VoucherListParams;
  onApply: (updates: Partial<VoucherListParams>) => void;
}

export function VoucherFiltersDrawer({ canReadPromotion, onClose, filters, onApply }: VoucherFiltersDrawerProps) {
  const [code, setCode] = useState(filters.code ?? '');
  const [promotionId, setPromotionId] = useState(filters.promotionId ?? '');
  const [promoPage, setPromoPage] = useState(0);
  const [promoSearch, setPromoSearch] = useState('');
  const [promoLabel, setPromoLabel] = useState('');
  const promotions = useVoucherPromotionOptions(canReadPromotion, promoPage, promoSearch);
  const promotionItems = promotions.isSuccess ? promotions.data.items : [];
  const promotionChoices = [
    { value: '', label: 'Tất cả khuyến mãi' },
    ...promotionItems.map(({ id, name }) => ({ value: id, label: name })),
    ...(promotionId && !promotionItems.some(({ id }) => id === promotionId)
      ? [{ value: promotionId, label: promoLabel || promotionId }] : []),
  ];
  const [enabled, setEnabled] = useState(filters.active == null ? '' : String(filters.active));
  const [start, setStart] = useState(formatVoucherDay(filters.dateFrom));
  const [end, setEnd] = useState(formatVoucherDay(filters.dateTo));
  const [record, setRecord] = useState<SoftDeleteState>(filters.deletedState ?? SoftDeleteState.ACTIVE);
  const [issues, setIssues] = useState<{ start?: string; end?: string; promotion?: string }>({});

  const apply = () => {
    const next: typeof issues = {};
    const dateFrom = parseVoucherDay(start);
    const dateTo = parseVoucherDay(end);
    if (start.trim() && !dateFrom) next.start = 'Nhập ngày hợp lệ theo dd/mm/yyyy.';
    if (end.trim() && !dateTo) next.end = 'Nhập ngày hợp lệ theo dd/mm/yyyy.';
    if (dateFrom && dateTo && dateFrom > dateTo) next.end = 'Ngày kết thúc lọc phải từ ngày bắt đầu.';
    if (promotionId.trim() && !UUID_PATTERN.test(promotionId.trim())) next.promotion = 'Nhập ID khuyến mãi hợp lệ.';
    setIssues(next);
    if (Object.keys(next).length) return;
    onApply({
      code: code.trim() || undefined,
      promotionId: promotionId.trim() || undefined,
      active: enabled ? enabled === 'true' : undefined,
      dateFrom, dateTo, deletedState: record, page: 0,
    });
    onClose();
  };

  const reset = () => {
    setCode(''); setPromotionId(''); setPromoLabel(''); setPromoSearch(''); setPromoPage(0); setEnabled(''); setStart(''); setEnd('');
    setRecord(SoftDeleteState.ACTIVE);
    setIssues({});
  };

  return (
    <Drawer open onClose={onClose} title="Bộ lọc mã giảm giá" size="md" footer={
      <>
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" form="voucher-filters">Áp dụng bộ lọc</Button>
      </>
    }>
      <form id="voucher-filters" noValidate onSubmit={(event) => { event.preventDefault(); apply(); }}
        data-frame="IND-EX-OVL-052" className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="voucher-filter-code" className="text-sm font-medium text-gray-700">Mã áp dụng</label>
          <Input id="voucher-filter-code" value={code} onChange={(event) => setCode(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="voucher-filter-promotion" className="text-sm font-medium text-gray-700">
            {canReadPromotion && !promotions.isError ? 'Khuyến mãi' : 'ID khuyến mãi'}
          </label>
          {canReadPromotion && !promotions.isError ? (
            <>
              <Select id="voucher-filter-promotion" options={promotionChoices} value={promotionId}
                onChange={(event) => {
                  setPromotionId(event.target.value);
                  setPromoLabel(promotionChoices.find(({ value }) => value === event.target.value)?.label ?? '');
                }} />
              <Input aria-label="Tìm tên khuyến mãi trong bộ lọc" placeholder="Tìm tên khuyến mãi"
                value={promoSearch} onChange={(event) => { setPromoSearch(event.target.value); setPromoPage(0); }} />
              {promotions.isPending && <p role="status" className="text-xs text-muted">Đang tải khuyến mãi…</p>}
              {promotions.isSuccess && (promotions.data.hasNext || promotions.data.hasPrevious) && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Button type="button" variant="secondary" size="sm" disabled={!promotions.data.hasPrevious} onClick={() => setPromoPage((page) => page - 1)}>Trang trước</Button>
                  Trang {promoPage + 1}
                  <Button type="button" variant="secondary" size="sm" disabled={!promotions.data.hasNext} onClick={() => setPromoPage((page) => page + 1)}>Trang sau</Button>
                </div>
              )}
            </>
          ) : (
            <Input id="voucher-filter-promotion" value={promotionId} onChange={(event) => setPromotionId(event.target.value)}
              error={Boolean(issues.promotion)} aria-describedby={issues.promotion ? 'voucher-promotion-id-error' : undefined} />
          )}
          {issues.promotion && <p id="voucher-promotion-id-error" className="text-xs text-danger-700">{issues.promotion}</p>}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="voucher-filter-active" className="text-sm font-medium text-gray-700">Trạng thái bật/tắt</label>
          <Select id="voucher-filter-active" options={VOUCHER_ACTIVE_OPTIONS} value={enabled} onChange={(event) => setEnabled(event.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <VoucherDateInput label="Bắt đầu từ" value={start} issue={issues.start} onChange={setStart} />
          <VoucherDateInput label="Kết thúc đến" value={end} issue={issues.end} onChange={setEnd} />
        </div>
        <p className="text-xs text-muted">Khoảng ngày lọc dùng mốc ngày của máy chủ (UTC).</p>
        <div className="space-y-1.5">
          <label htmlFor="voucher-filter-record" className="text-sm font-medium text-gray-700">Tình trạng bản ghi</label>
          <Select id="voucher-filter-record" options={RECORD_OPTIONS} value={record} onChange={(event) => setRecord(event.target.value as SoftDeleteState)} />
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={reset}>Đặt lại bộ lọc</Button>
      </form>
    </Drawer>
  );
}
