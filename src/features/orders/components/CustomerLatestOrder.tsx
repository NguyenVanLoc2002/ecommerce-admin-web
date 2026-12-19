import { Link, useLocation } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { useOrders } from '../hooks/useOrders';
import { OrderStageBadge } from './OrderStageBadge';

export function CustomerLatestOrder({ customerId }: { customerId: string }) {
  const location = useLocation();
  const originState: unknown = location.state;
  const { data, error, isError, isLoading, refetch } = useOrders({ customerId, page: 0, size: 1, sort: 'createdAt,desc' });
  const order = data?.items.find((item) => item.customerId === customerId);
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  return (
    <section className="min-w-0 rounded-xl border border-line bg-white">
      <h2 className="border-b border-line px-4 py-3 text-base font-bold text-ink">Đơn hàng gần nhất</h2>
      <div className="space-y-3 p-4 text-sm">
        {isLoading ? <p role="status" className="text-gray-600">Đang tải đơn gần nhất…</p> :
          isError ? (
            <ErrorCard message={forbidden ? 'Bạn không có quyền xem đơn hàng.' : 'Không tải được đơn gần nhất.'}
              onRetry={forbidden ? undefined : () => void refetch()} />
          ) : order ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  to={routes.orders.detail(order.id)}
                  state={{ customerHistoryReturn: { customerId, search: location.search, state: originState } }}
                  className="font-mono font-semibold text-primary-700 hover:underline [overflow-wrap:anywhere]"
                >
                  #{order.orderCode}
                </Link>
                <OrderStageBadge kind="order" status={order.status} />
              </div>
              <dl className="grid gap-2 sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs text-gray-600">Tổng giá trị đơn</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums [overflow-wrap:anywhere]">{formatMoney(order.totalAmount)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-gray-600">Ngày tạo</dt>
                  <dd className="mt-0.5 font-semibold"><time dateTime={order.createdAt}>{formatDateTime(order.createdAt)}</time></dd>
                </div>
              </dl>
            </>
          ) : <p className="text-gray-600">Khách hàng chưa có đơn hàng.</p>}
      </div>
    </section>
  );
}
