import { Link, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { OrderReturns } from '../components/OrderReturns';
import { returnStatusLabels } from '../components/returnDisplay';
import { returnStatuses } from '../services/orderReturnService';

export function OrderReturnsPage() {
  const [params, setParams] = useSearchParams();
  const status = returnStatuses.find((value) => value === params.get('status'));
  const orderParam = params.get('orderId') ?? '';
  const orderId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(orderParam) ? orderParam : undefined;
  const rawPage = Number(params.get('page') ?? 0);
  const page = Number.isInteger(rawPage) && rawPage >= 0 && rawPage <= 2147483647 ? rawPage : 0;

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 p-4 sm:p-6">
        <PageHeader title="Đổi trả" actions={<Link to={routes.orders.list}>Về đơn hàng</Link>} />
        <label className="flex flex-wrap items-center gap-2">
          Trạng thái đổi trả
          <select
            className="rounded-md border border-gray-300 bg-white px-3 py-2"
            value={status ?? ''}
            onChange={(event) => {
              const updated = new URLSearchParams(params);
              updated.delete('page');
              if (event.target.value) updated.set('status', event.target.value);
              else updated.delete('status');
              setParams(updated);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {returnStatuses.map((value) => <option key={value} value={value}>{returnStatusLabels[value]}</option>)}
          </select>
        </label>
        <section aria-label="Yêu cầu đổi trả" className="min-w-0 rounded-lg border border-gray-200 bg-white p-3 sm:p-5">
          <OrderReturns filterOrderId={orderId} status={status} page={page} onPageChange={(next) => {
            const updated = new URLSearchParams(params);
            updated.set('page', String(next));
            setParams(updated);
          }} />
        </section>
      </div>
    </AdminLayout>
  );
}
