import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, ShoppingBag, Copy, Check } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader, useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDateTime } from '@/shared/utils/formatDate';
import { routes } from '@/constants/routes';
import { AppError } from '@/shared/types/api.types';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { useReservationAccess } from '@/features/inventory/hooks/useReservationAccess';
import { OrderReturns } from '../components/OrderReturns';
import { useOrder } from '../hooks/useOrder';
import { OrderCarrierSnapshotCard } from '../components/OrderCarrierSnapshotCard';
import { OrderStatusStepper } from '../components/OrderStatusStepper';
import { OrderActionPanel } from '../components/OrderActionPanel';
import { OrderAddressCard } from '../components/OrderAddressCard';
import { OrderItemsTable } from '../components/OrderItemsTable';
import { OrderPaymentSummary } from '../components/OrderPaymentSummary';
import { OrderTaxSnapshots } from '@/features/tax/OrderTaxSnapshots';
import { OrderShipmentPanel } from '@/features/shipments';
import { visibleOrderAttention } from '../utils/orderPresentation';
import { OrderStageBadge } from '../components/OrderStageBadge';
import { OrderAttention } from '../components/OrderTable';

const ACTION_LINK = 'inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-gray-900 hover:bg-primary-50 focus-visible:outline-primary-600';

const RELATED_LINK = 'inline-flex min-h-10 items-center gap-2 rounded-md px-2 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-primary-600';

function linked(path: string, params: Record<string, string>) {
  return `${path}?${new URLSearchParams(params).toString()}`;
}

function Section({ title, headingId, children }: { title: string; headingId?: string; children: ReactNode }) {
  return <section aria-labelledby={headingId} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
    <h2 id={headingId} className="border-b border-line px-4 py-3 text-base font-bold text-gray-900">{title}</h2>
    <div className="min-w-0 px-4 py-4">{children}</div>
  </section>;
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const navigationState: unknown = useLocation().state;
  const from = navigationState !== null && typeof navigationState === 'object' &&
    'customerHistoryReturn' in navigationState ? navigationState.customerHistoryReturn : undefined;
  const orderId = id ?? '';
  const permission = useStaffSessionPermissions();
  const allowed = (code: string) => Boolean(permission.isSuccess && permission.data.active &&
    permission.data.permissions.some((item) => item.code === code && item.allowed));
  const canViewReturns = allowed('return.read');
  const canViewTax = allowed('order.tax.read');
  const canViewPayments = allowed('payment.read');
  const canViewShipment = allowed('shipment.read');
  const canCreateShipment = allowed('shipment.write');
  const canViewInvoices = allowed('invoice.read');
  const canViewStock = allowed('inventory.read');
  const canViewProduct = allowed('product.read');
  const canViewCustomer = allowed('customer.read');
  const reservations = useReservationAccess();
  const canViewReservations = reservations.isSuccess && reservations.data != null;
  const [returnPage, setReturnPage] = useState(0);
  const [copyState, setCopyState] = useState<'ready' | 'copied' | 'error'>('ready');

  const { data: order, isLoading, isError, error, refetch } = useOrder(orderId);
  const customerHistoryReturn =
    canViewCustomer && order && typeof from === 'object' && from !== null &&
    'customerId' in from && from.customerId === order.customerId &&
    'search' in from && typeof from.search === 'string'
      ? { search: from.search, state: 'state' in from ? from.state : undefined }
      : undefined;
  const fulfillment = order?.adminFulfillment;
  const attention = visibleOrderAttention(fulfillment);
  const primaryVariant = order?.items.length === 1 ? order.items[0].variantId : undefined;
  const statusForbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  useBreadcrumbLabel(routes.orders.detail(orderId), order?.orderCode ?? (isLoading ? 'Đang tải…' : 'Đơn hàng'));

  async function copy(code: string) {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(code);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  }

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 p-4 sm:p-6">
        {isLoading ? <SkeletonDetail />
          : isError ? <ErrorCard message={statusForbidden ? 'Bạn không có quyền xem đơn hàng này.' : undefined} onRetry={() => void refetch()} />
          : !order ? <EmptyState icon={<ShoppingBag className="size-10" />} title="Không tìm thấy đơn hàng"
              message="Đơn có thể không còn tồn tại hoặc đường dẫn không hợp lệ."
              action={{ label: 'Về danh sách đơn hàng', onClick: () => navigate(routes.orders.list) }} />
          : <>
          <Link className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline" to={routes.orders.list}>
            <ArrowLeft className="size-4" aria-hidden /> Về danh sách đơn hàng
          </Link>
          <PageHeader title={`Đơn #${order.orderCode}`} description={formatDateTime(order.createdAt)} actions={<>
            <Button variant="ghost" size="icon-sm" aria-label={copyState === 'copied' ? 'Đã sao chép mã đơn' : 'Sao chép mã đơn'}
              onClick={() => void copy(order.orderCode)}>
              {copyState === 'copied' ? <Check className="size-4" /> : <Copy className="size-4" />}
            </Button>
            {canViewReturns && <a href="#order-returns" className={ACTION_LINK}>Hồ sơ đổi trả <ArrowUpRight className="size-4" aria-hidden /></a>}
          </>} />
          {copyState === 'error' && <p role="status" className="text-xs text-gray-600">Không thể sao chép tự động. Bạn có thể chọn và sao chép mã đơn.</p>}

          <dl aria-label="Tóm tắt đơn hàng" className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border border-line bg-white px-4 py-3 lg:grid-cols-4">
            <SummaryCell label="Đơn hàng"><OrderStageBadge kind="order" status={order.status} /></SummaryCell>
            <SummaryCell label="Thanh toán"><OrderStageBadge kind="payment" status={order.paymentStatus} paymentMethod={order.paymentMethod} /></SummaryCell>
            <SummaryCell label="Vận đơn">{fulfillment ? <OrderStageBadge kind="shipment" status={fulfillment.shipmentStatus} /> : 'Chưa xác minh được'}</SummaryCell>
            <SummaryCell label="Tổng giá trị đơn hàng"><span className="break-words text-lg font-bold tabular-nums text-primary-700 sm:text-xl">{formatMoney(order.totalAmount)}</span></SummaryCell>
          </dl>
          {attention && <OrderAttention code={attention} />}

          <div className={canViewShipment || canViewPayments ? 'grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : undefined}>
            <Section title="Xử lý đơn hàng" headingId="order-actions-title">
              <OrderActionPanel order={order} refetch={() => { void refetch(); }}
                canWrite={allowed('order.write')} canCancel={allowed('order.write.restricted')}
                recheckGrant={async (grant) => {
                  const next = await permission.refetch();
                  return next.isSuccess && next.data.active && next.data.permissions.some(({ code, allowed }) => code === grant && allowed);
                }}
              />
            </Section>
            {(canViewShipment || canViewPayments) && <nav aria-labelledby="order-related-title"
              className="min-w-0 rounded-xl border border-line bg-white">
              <h2 id="order-related-title" className="border-b border-line px-4 py-3 text-base font-bold text-gray-900">Liên quan đến đơn</h2>
              <div className="flex flex-wrap gap-x-2 px-2 py-4">
                {canViewShipment && <Link className={RELATED_LINK} to={linked(routes.shipments.list, { orderId: order.id })}>
                  Xem vận đơn <ArrowRight className="size-4 shrink-0" aria-hidden />
                </Link>}
                {canViewPayments && <Link className={RELATED_LINK} to={linked(routes.payments.list, { orderCode: order.orderCode })}>
                  Xem thanh toán <ArrowRight className="size-4 shrink-0" aria-hidden />
                </Link>}
              </div>
            </nav>}
          </div>

          {(canViewReservations || canViewStock) && <Section title="Kho và giữ tồn">
            <div className="flex flex-wrap gap-2">
              {canViewReservations && <Link className={ACTION_LINK} to={linked(routes.inventory.reservations, { orderId: order.id })}>Xem giữ tồn</Link>}
              {canViewStock && primaryVariant && <Link className={ACTION_LINK} to={linked(routes.inventory.stock, { 'stock.variantId': primaryVariant })}>Xem tồn SKU</Link>}
              {canViewStock && !primaryVariant && order.items.length > 1 && <p className="self-center text-sm text-gray-600">Mở tồn từng SKU ở danh sách sản phẩm bên dưới.</p>}
            </div>
          </Section>}

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              <Section title="Tiến trình đơn hàng">
                <p className="mb-3 text-sm text-gray-600">Tạo đơn: <time dateTime={order.createdAt} className="font-medium text-gray-900">{formatDateTime(order.createdAt)}</time></p>
                <OrderStatusStepper status={order.status} />
              </Section>
              <OrderItemsTable items={order.items} subtotal={order.subTotal} discountAmount={order.discountAmount}
                shippingFee={order.shippingFee} total={order.totalAmount} voucherCode={order.voucherCode}
                canReadProducts={canViewProduct} canReadInventory={canViewStock} />
              <OrderPaymentSummary paymentMethod={order.paymentMethod} paymentStatus={order.paymentStatus}
                totalAmount={order.totalAmount} orderCode={order.orderCode} canReadPayments={canViewPayments} />
              {canViewShipment && <OrderShipmentPanel orderId={order.id} shippingFee={order.shippingFee}
                orderStatus={order.status} cancellationStatus={fulfillment?.cancellationStatus} />}
            </div>
            <div className="min-w-0 space-y-4">
              <Section title="Khách hàng lúc mua">
                {order.customerSnapshotAvailable ? <div className="space-y-1 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold text-gray-900">{order.customerNameSnapshot ?? 'Chưa có tên'}</p>
                  {order.customerEmailSnapshot && <p className="text-sm text-gray-600">{order.customerEmailSnapshot}</p>}
                </div> : <p className="text-sm text-gray-600">Chưa lưu thông tin khách hàng lúc đặt đơn.</p>}
                {canViewCustomer && order.currentCustomerProfileAvailable &&
                  <Link className="mt-2 block text-sm text-primary-700 hover:underline [overflow-wrap:anywhere]" to={{ pathname: routes.customers.detail(order.customerId), search: customerHistoryReturn?.search }}
                    state={customerHistoryReturn?.state}>
                    Hồ sơ hiện tại: {order.currentCustomerName ?? order.currentCustomerEmail ?? order.customerId}
                  </Link>}
              </Section>
              <OrderAddressCard receiverName={order.receiverName} receiverPhone={order.receiverPhone}
                shippingStreet={order.shippingStreet} shippingWard={order.shippingWard}
                shippingDistrict={order.shippingDistrict} shippingCity={order.shippingCity} shippingPostalCode={order.shippingPostalCode} />
              {order.customerNote && <Section title="Ghi chú của khách"><p className="whitespace-pre-wrap text-sm text-gray-700 [overflow-wrap:anywhere]">{order.customerNote}</p></Section>}
              {order.freeShippingSnapshot && <Section title="Miễn phí vận chuyển lúc mua">
                <dl className="space-y-2 text-sm">
                  <SnapshotAmount label="Phí hãng báo lúc mua" value={order.freeShippingSnapshot.quotedFee} />
                  <SnapshotAmount label="Phí thu khách" value={order.shippingFee} />
                  <SnapshotAmount label="Tiền hàng đủ điều kiện" value={order.freeShippingSnapshot.eligibleAmount} />
                  <SnapshotAmount label={`Ngưỡng tại phiên bản ${order.freeShippingSnapshot.policyRevision}`} value={order.freeShippingSnapshot.threshold} />
                </dl>
              </Section>}
              {canViewTax && <OrderTaxSnapshots orderId={order.id} />}
              {canViewInvoices && <Section title="Hóa đơn"><Link className={ACTION_LINK} to={linked(routes.invoices.list, { orderCode: order.orderCode })}>Xem hóa đơn của đơn</Link></Section>}
              {(canViewShipment || canCreateShipment) && <OrderCarrierSnapshotCard order={order}
                canCreateShipment={canCreateShipment && !fulfillment?.shipmentStatus}
                canReadShipments={canViewShipment} onCreateShipment={() => navigate(routes.shipments.createForOrder(order.id))} />}
            </div>
          </div>
          {canViewReturns && <section id="order-returns" className="scroll-mt-5 rounded-xl border border-line bg-white p-4"
            aria-labelledby="order-returns-title">
            <h2 id="order-returns-title" className="text-base font-bold">Hồ sơ đổi trả</h2>
            <OrderReturns orderId={order.id} orderItems={order.items} page={returnPage} onPageChange={setReturnPage} />
          </section>}
        </>}
      </div>
    </AdminLayout>
  );
}

function SummaryCell({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs text-gray-600">{label}</dt><dd className="mt-1">{children}</dd></div>;
}

function SnapshotAmount({ label, value }: { label: string; value: number }) {
  return <div className="flex min-w-0 justify-between gap-3">
    <dt className="min-w-0 text-gray-600">{label}</dt>
    <dd className="whitespace-nowrap text-right font-medium tabular-nums">{formatMoney(value)}</dd>
  </div>;
}
