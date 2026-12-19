import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { OrderReturns } from '../components/OrderReturns';
import { returnStatusLabels } from '../components/returnDisplay';
import { returnStatuses, type ReturnStatus } from '../services/orderReturnService';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const orderCode = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;

export function OrderReturnsPage() {
  const [params, setParams] = useSearchParams();
  const status = returnStatuses.find((value) => value === params.get('status'));
  const orderParam = params.get('orderId') ?? '';
  const returnParam = params.get('returnId') ?? '';
  const codeParam = params.get('orderCode') ?? '';
  const filterId = uuid.test(orderParam) ? orderParam.toLowerCase() : undefined;
  const filterCode = !filterId && orderCode.test(codeParam) ? codeParam : undefined;
  const initialReturnId = uuid.test(returnParam) ? returnParam.toLowerCase() : undefined;
  const rawPage = Number(params.get('page') ?? 0);
  const page = Number.isInteger(rawPage) && rawPage >= 0 && rawPage <= 107374182 ? rawPage : 0;

  const setFilters = (fields: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    next.delete('returnId');
    Object.entries(fields).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    setParams(next);
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Yêu cầu đổi trả"
          description="Tiếp nhận, kiểm hàng và xác nhận kết quả xử lý theo từng hồ sơ."
          actions={<Link className="text-sm font-medium text-primary-700 hover:underline" to={routes.orders.list}>Về đơn hàng</Link>} />
        <OrderReturns filterOrderId={filterId} filterOrderCode={filterCode} initialReturnId={initialReturnId}
          status={status} page={page} onPageChange={(next) => {
            const updated = new URLSearchParams(params);
            updated.delete('returnId');
            updated.set('page', String(next));
            setParams(updated);
          }}
          queueControls={(canReadOrder) => (
            <ReturnQueueFilters key={filterId ?? filterCode ?? ''} filterId={filterId} filterCode={filterCode}
              canReadOrder={canReadOrder} status={status}
              onSearch={(code) => setFilters({ orderId: '', orderCode: code })}
              onStatus={(value) => setFilters({ status: value })} />
          )}
        />
      </div>
    </AdminLayout>
  );
}

interface ReturnQueueFiltersProps {
  filterId?: string;
  filterCode?: string;
  canReadOrder: boolean;
  status?: ReturnStatus;
  onSearch: (code: string) => void;
  onStatus: (status: string) => void;
}

function ReturnQueueFilters({ filterId, filterCode, canReadOrder, status, onSearch, onStatus }: ReturnQueueFiltersProps) {
  const [keyword, setKeyword] = useState(filterCode ?? '');
  const [error, setError] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canReadOrder) return;
    const input = keyword.trim().replace(/^#/, '');
    if (input && !orderCode.test(input)) { setError(true); return; }
    setKeyword(input);
    setError(false);
    onSearch(input);
  }

  return (
    <div className="min-w-0 space-y-3">
      <form className="min-w-0 space-y-1.5" onSubmit={submit}>
        <label className="block text-sm font-medium" htmlFor="return-order-code">Tra theo mã đơn</label>
        <Input id="return-order-code" placeholder="Nhập mã đơn đầy đủ" value={keyword} maxLength={81}
          error={error} autoComplete="off" disabled={!canReadOrder}
          aria-describedby={!canReadOrder || error ? 'return-code-help' : undefined}
          onChange={(event) => { setKeyword(event.target.value); setError(false); }} />
        {error && <p id="return-code-help" className="text-xs text-danger-700" role="alert">Mã đơn chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.</p>}
        {!canReadOrder && <p id="return-code-help" className="text-xs text-muted">Cần quyền đọc đơn hàng để tra mã đơn.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" variant="secondary" disabled={!canReadOrder || !keyword.trim()}
            leftIcon={<Search className="size-3.5" aria-hidden />}>Tra mã</Button>
          {(filterCode || filterId) && <Button type="button" size="sm" variant="ghost" onClick={() => {
            setKeyword(''); setError(false); onSearch('');
          }}>Xóa bộ lọc đơn</Button>}
        </div>
      </form>
      {filterId && <p className="text-xs text-muted [overflow-wrap:anywhere]">Đang lọc ID đơn: {filterId}</p>}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium" htmlFor="return-status">Trạng thái yêu cầu</label>
        <Select id="return-status" value={status ?? ''} onChange={(event) => onStatus(event.target.value)}
          options={[
            { value: '', label: 'Tất cả trạng thái' },
            ...returnStatuses.map((value) => ({ value, label: returnStatusLabels[value] })),
          ]} />
      </div>
    </div>
  );
}
