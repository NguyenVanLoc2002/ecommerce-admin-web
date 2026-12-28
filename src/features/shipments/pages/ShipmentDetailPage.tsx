import { ArrowLeft, Truck } from 'lucide-react';
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { orderService } from '@/features/orders/services/orderService';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import {
  getWave3AdminErrorMessage,
  isConcurrencyErrorCode,
} from '@/shared/utils/adminPhase3Errors';
import { CancelShipmentProviderModal } from '../components/CancelShipmentProviderModal';
import { ShipmentDetail } from '../components/ShipmentDetail';
import { ShipmentEditModal } from '../components/ShipmentEditModal';
import { ShipmentStatusUpdateModal } from '../components/ShipmentStatusUpdateModal';
import { useCancelShipmentProvider } from '../hooks/useCancelShipmentProvider';
import { useShipment } from '../hooks/useShipment';
import { useShipmentOrderReference } from '../hooks/useShipmentOrderReference';
import { useSyncShipmentProvider } from '../hooks/useSyncShipmentProvider';
import { useReconcileShipmentBooking } from '../hooks/useReconcileShipmentBooking';
import { useUpdateShipment } from '../hooks/useUpdateShipment';
import { useUpdateShipmentStatus } from '../hooks/useUpdateShipmentStatus';
import type { CancelShipmentProviderFormValues } from '../schemas/cancelShipmentProviderSchema';
import type { CreateShipmentFormValues } from '../schemas/createShipmentSchema';
import type { UpdateStatusFormValues } from '../schemas/updateStatusSchema';
import { mapShipmentFormToUpdateRequest } from '../utils/shipmentPayload';
import { shipmentBookingNoticeMode } from '../utils/shipmentDisplay';

export function ShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const shipmentId = id ?? '';
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [cancelProviderOpen, setCancelProviderOpen] = useState(false);

  const { data: shipment, isLoading, isError, refetch } = useShipment(shipmentId);
  const updateStatus = useUpdateShipmentStatus(shipmentId);
  const updateShipment = useUpdateShipment(shipmentId);
  const syncProvider = useSyncShipmentProvider(shipmentId);
  const reconcileBooking = useReconcileShipmentBooking(shipmentId);
  const cancelProvider = useCancelShipmentProvider(shipmentId);
  const { data: permission } = useStaffSessionPermissions();
  const allowed = (code: string) => permission?.active === true &&
    permission.permissions.some((grant) => grant.code === code && grant.allowed);
  const canReadOrder = allowed('order.read');
  const canWrite = allowed('shipment.write');
  const canMaintain = allowed('shipment.write.restricted');
  const orderId = canReadOrder ? shipment?.orderId : undefined;
  const { data: order } = useShipmentOrderReference(orderId);
  const cancellationQuery = useQuery({
    queryKey: ['orders', orderId ?? '', 'cancellation'],
    queryFn: () => orderService.getCancellation(orderId ?? ''),
    enabled: Boolean(orderId),
    retry: false,
  });
  const cancellation = cancellationQuery.data ?? cancelProvider.data;
  const [uncertainShipmentId, setUncertainShipmentId] = useState<string>();
  const cancellationUncertain = uncertainShipmentId === shipmentId &&
    (!cancellation || cancellation.status === 'PENDING' || cancellation.status === 'UNKNOWN');
  const cancellationBlocksManualStatus = cancellationUncertain || Boolean(cancellation && cancellation.status !== 'REJECTED') ||
    Boolean(orderId && !cancellationQuery.isSuccess);
  const commandRunning = useRef(false);
  const actionPending = updateStatus.isPending || updateShipment.isPending || syncProvider.isPending
    || reconcileBooking.isPending || cancelProvider.isPending;
  const acquireCommand = () => {
    if (commandRunning.current) return false;
    commandRunning.current = true;
    return true;
  };

  useBreadcrumbLabel(
    routes.shipments.detail(shipmentId),
    isLoading
      ? 'Đang tải…'
      : (shipment?.shipmentCode
        ?? shipment?.trackingNumber
        ?? (isError ? 'Đang tải…' : 'Không tìm thấy')),
  );

  const handleUpdateStatus = async (values: UpdateStatusFormValues) => {
    if (!canWrite || cancellationBlocksManualStatus || !acquireCommand()) return;
    try {
      await updateStatus.mutateAsync({ status: values.status, description: values.note });
      toast.success('Đã cập nhật trạng thái vận đơn.');
      setStatusModalOpen(false);
    } catch (error) {
      toast.error(error instanceof AppError ? getWave3AdminErrorMessage(error, 'Không thể cập nhật trạng thái vận đơn.') : 'Không thể cập nhật trạng thái vận đơn.');
      if (error instanceof AppError && (error.code === 'ORDER_STATUS_INVALID' || error.code === 'SHIPMENT_STATUS_INVALID' || isConcurrencyErrorCode(error.code))) void refetch();
    } finally {
      commandRunning.current = false;
    }
  };

  const handleEditShipment = async (values: CreateShipmentFormValues) => {
    if (!canWrite || !acquireCommand()) return;
    try {
      await updateShipment.mutateAsync(mapShipmentFormToUpdateRequest(values));
      toast.success('Đã lưu chi tiết vận đơn.');
      setEditModalOpen(false);
    } catch (error) {
      if (error instanceof AppError && (error.code === 'SHIPMENT_ALREADY_EXISTS' || isConcurrencyErrorCode(error.code))) void refetch();
      throw error;
    } finally {
      commandRunning.current = false;
    }
  };

  const handleSyncProvider = async () => {
    if (!canWrite || !acquireCommand()) return;
    try {
      const result = await syncProvider.mutateAsync();
      if (result.status === 'FAILED' || result.status === 'RETURNED') {
        toast.warning('Đã kiểm tra với hãng. Xem kết quả thực tế trong trạng thái vận đơn.');
      } else {
        toast.success('Đã kiểm tra trạng thái vận đơn với hãng.');
      }
    } catch (error) {
      toast.error(error instanceof AppError ? getWave3AdminErrorMessage(error, 'Không thể đồng bộ trạng thái từ hãng.') : 'Không thể đồng bộ trạng thái từ hãng.');
    } finally {
      commandRunning.current = false;
    }
  };

  const handleReconcileBooking = async () => {
    const bookingMode = shipmentBookingNoticeMode(order?.status, cancellation?.status ?? order?.adminFulfillment?.cancellationStatus);
    if (!canMaintain || bookingMode === 'history' || !acquireCommand()) return;
    try {
      const result = await reconcileBooking.mutateAsync();
      if (result.bookingStatus === 'SUCCEEDED') {
        toast.success('Hãng đã xác nhận đặt vận đơn.');
      } else {
        toast.warning('Chưa có kết quả xác nhận đặt vận đơn. Cần đối soát thêm.');
      }
    } catch (error) {
      toast.error(error instanceof AppError ? getWave3AdminErrorMessage(error, 'Không thể đối soát đặt vận đơn.') : 'Không thể đối soát đặt vận đơn.');
    } finally {
      commandRunning.current = false;
    }
  };

  const handleCancelProvider = async (values: CancelShipmentProviderFormValues) => {
    if (!canMaintain || cancellationUncertain || cancellation?.status === 'PENDING'
        || cancellation?.status === 'UNKNOWN' || !acquireCommand()) return;
    try {
      const operation = await cancelProvider.mutateAsync({ reason: values.reason });
      setUncertainShipmentId(undefined);
      if (operation.status === 'UNKNOWN' || operation.status === 'PENDING') {
        toast.warning('Yêu cầu hủy đang chờ đối soát.');
      } else if (operation.status === 'REJECTED') {
        toast.error('Hãng không xác nhận hủy yêu cầu này.');
      } else if (operation.orderStatus === 'CANCELLED') {
        toast.success('Đã xác nhận hủy vận đơn và đơn hàng.');
      } else {
        toast.warning('Đã xác nhận hủy phía hãng. Kiểm tra trạng thái đơn hàng liên kết.');
      }
      setCancelProviderOpen(false);
    } catch (error) {
      if (!(error instanceof AppError)) {
        setUncertainShipmentId(shipmentId);
        setCancelProviderOpen(false);
        if (orderId) void cancellationQuery.refetch();
        toast.warning('Chưa xác định kết quả. Kiểm tra lại vận đơn hoặc đơn liên kết, không gửi lại ngay.');
      } else {
        toast.error(getWave3AdminErrorMessage(error, 'Không thể yêu cầu hủy phía hãng.'));
      }
    } finally {
      commandRunning.current = false;
    }
  };

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="p-6">
          <SkeletonDetail />
        </div>
      </AdminLayout>
    );
  }

  if (isError) {
    return (
      <AdminLayout>
        <div className="p-6">
          <ErrorCard onRetry={() => void refetch()} />
        </div>
      </AdminLayout>
    );
  }

  if (!shipment) {
    return (
      <AdminLayout>
        <div className="p-6">
          <EmptyState
            icon={<Truck className="h-10 w-10" />}
            title="Không tìm thấy vận đơn"
            message="Vận đơn không tồn tại hoặc không còn khả dụng."
            action={{ label: 'Về danh sách vận đơn', onClick: () => navigate(routes.shipments.list) }}
          />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => navigate(routes.shipments.list)}
            aria-label="Về danh sách vận đơn"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <PageHeader
            title={shipment.shipmentCode || shipment.trackingNumber || 'Chi tiết vận đơn'}
            description={
              shipment.carrier
                ? `Đơn #${shipment.orderCode} - ${shipment.carrier}`
                : `Đơn #${shipment.orderCode}`
            }
            actions={<CopyValueButton value={shipment.id} label="Sao chép mã định danh vận đơn" />}
          />
        </div>

        <ShipmentDetail
          shipment={shipment}
          order={order}
          cancellation={cancellation}
          canReadOrder={canReadOrder}
          canWrite={canWrite}
          canMaintain={canMaintain}
          cancellationUncertain={cancellationUncertain}
          cancellationUnavailable={Boolean(orderId && (cancellationQuery.isPending || cancellationQuery.isError))}
          actionPending={actionPending}
          onEdit={() => setEditModalOpen(true)}
          onUpdateStatus={() => setStatusModalOpen(true)}
          onSyncProvider={() => void handleSyncProvider()}
          onCancelProvider={() => setCancelProviderOpen(true)}
          onReconcileBooking={() => void handleReconcileBooking()}
          providerSyncPending={syncProvider.isPending}
          providerCancelPending={cancelProvider.isPending}
          bookingReconcilePending={reconcileBooking.isPending}
        />
      </div>

      <ShipmentEditModal
        open={canWrite && editModalOpen}
        onClose={() => setEditModalOpen(false)}
        shipment={shipment}
        isSubmitting={updateShipment.isPending}
        onSubmit={handleEditShipment}
      />

      <ShipmentStatusUpdateModal
        open={canWrite && !cancellationBlocksManualStatus && statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        currentStatus={shipment.status}
        shipmentCode={shipment.shipmentCode}
        isSubmitting={updateStatus.isPending}
        onSubmit={(values) => void handleUpdateStatus(values)}
      />

      <CancelShipmentProviderModal
        open={canMaintain && cancelProviderOpen}
        onClose={() => setCancelProviderOpen(false)}
        shipmentCode={shipment.shipmentCode}
        isSubmitting={cancelProvider.isPending}
        onSubmit={(values) => void handleCancelProvider(values)}
      />
    </AdminLayout>
  );
}
