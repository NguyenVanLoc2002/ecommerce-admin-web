import { ArrowLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AppError } from '@/shared/types/api.types';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { toast } from '@/shared/stores/uiStore';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { useCreateShipment } from '../hooks/useCreateShipment';
import { useShipmentOrderReference } from '../hooks/useShipmentOrderReference';
import { CreateShipmentForm } from '../components/CreateShipmentForm';
import type { CreateShipmentFormValues } from '../schemas/createShipmentSchema';
import { mapShipmentFormToCreateRequest } from '../utils/shipmentPayload';
import { formatMoney } from '@/shared/utils/formatMoney';
import { getOrderShipmentEligibilityMessage } from '@/shared/utils/orderShipmentEligibility';

function eligibilityError(message: string) {
  return new AppError({ success: false, code: 'ORDER_STATUS_INVALID', message, path: '', timestamp: '' });
}

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export function CreateShipmentPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') ?? '';
  const [lookup, setLookup] = useState(orderId);
  const submitLock = useRef(false);
  const createShipment = useCreateShipment();
  const { data: permission, isLoading: permissionLoading, isError: permissionError, refetch: refetchPermission } = useStaffSessionPermissions();
  const allows = (code: string) => permission?.active === true &&
    permission.permissions.some((grant) => grant.code === code && grant.allowed);
  const canReadOrder = allows('order.read');
  const canCreate = allows('shipment.write') && canReadOrder;
  const canReadCarrier = allows('carrier.read');
  const canOverrideCarrier = allows('shipment.carrier.override');

  const { data: order, isLoading: orderLoading, isError: orderError, refetch: refetchOrder } =
    useShipmentOrderReference(canCreate && uuid.test(orderId) ? orderId : undefined);

  const handleSubmit = async (values: CreateShipmentFormValues) => {
    if (!canCreate || !order || order.id !== values.orderId || createShipment.isPending || submitLock.current) return;
    submitLock.current = true;
    try {
      const latest = await refetchOrder();
      if (!latest.isSuccess || latest.data.id !== values.orderId) {
        throw eligibilityError('Chưa xác minh được trạng thái đơn. Hãy tải lại trước khi gửi.');
      }
      const blocker = getOrderShipmentEligibilityMessage(latest.data);
      if (blocker) throw eligibilityError(blocker);
      const shipment = await createShipment.mutateAsync(mapShipmentFormToCreateRequest(values));
      if (shipment.bookingStatus === 'UNKNOWN' || shipment.bookingStatus === 'PENDING') {
        toast.warning('Vận đơn đã được ghi nhận nhưng hãng chưa xác nhận. Hãy đối soát thay vì tạo lại.');
      } else if (shipment.bookingStatus === 'FAILED_FINAL') {
        toast.warning('Vận đơn đã được ghi nhận nhưng không đặt được với hãng.');
      } else {
        toast.success('Đã tạo vận đơn.');
      }
      navigate(routes.shipments.detail(shipment.id));
    } finally {
      submitLock.current = false;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-4 p-4 sm:p-6">
        <Button variant="link" type="button" onClick={() => navigate(routes.shipments.list)} leftIcon={<ArrowLeft className="h-4 w-4" />}>
          Về vận đơn
        </Button>
        <PageHeader title="Tạo vận đơn" description="Chọn đơn, xem lại dữ liệu lúc đặt hàng và xác nhận yêu cầu tạo vận đơn." />
        {!canCreate ? (
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <p role={permissionLoading ? 'status' : 'alert'} className="text-sm">
              {permissionLoading ? 'Đang kiểm tra quyền…' : permissionError ? 'Không kiểm tra được quyền tạo vận đơn.' : 'Bạn không có quyền đọc đơn và tạo vận đơn.'}
            </p>
            {permissionError && <Button variant="link" onClick={() => void refetchPermission()}>Thử lại</Button>}
          </div>
        ) : (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              <form className="rounded-lg border border-gray-200 bg-white p-4" onSubmit={(event) => {
                event.preventDefault();
                if (!uuid.test(lookup.trim())) return;
                setSearchParams((old) => { const next = new URLSearchParams(old); next.set('orderId', lookup.trim()); return next; });
              }}>
                <label htmlFor="shipment-lookup-order" className="text-sm font-semibold">Đơn cần giao</label>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <Input id="shipment-lookup-order" className="min-w-48 flex-1" placeholder="Nhập UUID của đơn" value={lookup} onChange={(event) => setLookup(event.target.value)} />
                  <Button type="submit" variant="secondary" disabled={!uuid.test(lookup.trim()) || orderLoading || createShipment.isPending}>Tìm đơn</Button>
                </div>
                {orderError && <p role="alert" className="mt-2 text-sm text-danger-700">Không tải được đơn. <button className="underline" type="button" onClick={() => void refetchOrder()}>Thử lại</button></p>}
                {orderLoading && <p role="status" className="mt-2 text-sm text-gray-600">Đang tải đơn…</p>}
              </form>
              {order && (
                <div className="min-w-0 rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
                  <CreateShipmentForm
                    key={order.id}
                    defaultOrderId={order.id}
                    order={order}
                    orderLoading={orderLoading}
                    orderError={orderError}
                    onRetryOrder={() => void refetchOrder()}
                    canOverrideCarrier={canOverrideCarrier}
                    canReadCarrier={canReadCarrier}
                    isSubmitting={createShipment.isPending}
                    onSubmit={handleSubmit}
                    onCancel={() => navigate(routes.shipments.list)}
                  />
                </div>
              )}
            </div>
            {order && (
              <section className="min-w-0 rounded-lg border border-gray-200 bg-white p-4">
                <h2 className="mb-3 text-sm font-semibold">Thông tin giao hàng lúc đặt đơn</h2>
                <dl className="space-y-2 break-words text-sm">
                  <div className="grid grid-cols-2 gap-2"><dt className="text-gray-500">Đơn</dt><dd><Link className="font-mono text-primary-700 hover:underline" to={routes.orders.detail(order.id)}>{order.orderCode}</Link></dd></div>
                  <div className="grid grid-cols-2 gap-2"><dt className="text-gray-500">Đơn vị lúc đặt</dt><dd>{order.carrierName ?? '—'}</dd></div>
                  <div className="grid grid-cols-2 gap-2"><dt className="text-gray-500">Cước khách</dt><dd className="tabular-nums">{formatMoney(order.shippingFee)}</dd></div>
                  <div className="grid grid-cols-2 gap-2"><dt className="text-gray-500">Tổng tiền đơn</dt><dd className="tabular-nums">{formatMoney(order.totalAmount)}</dd></div>
                </dl>
              </section>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
