import { useRef, useState } from 'react';
import { ArrowLeft, CreditCard } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { formatMoney } from '@/shared/utils/formatMoney';
import { RefundCasesPanel } from '@/features/refund-cases/RefundCasesPage';
import { PaymentDetail } from '../components/PaymentDetail';
import { PaymentAuditPanel } from '../components/PaymentAuditPanel';
import { canCollectCod } from '../utils/paymentPresentation';
import { useMarkPaymentPaid } from '../hooks/useMarkPaymentPaid';
import { usePayment } from '../hooks/usePayment';
import { usePaymentTransactions } from '../hooks/usePaymentTransactions';

export function PaymentDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <PaymentDetailContent key={id} paymentId={id ?? ''} />;
}

function PaymentDetailContent({ paymentId }: { paymentId: string }) {
  const navigate = useNavigate();
  const { confirm } = useConfirmDialog();
  const permissions = useStaffSessionPermissions();
  const allowed = (code: string) => !permissions.isError && permissions.data?.active === true
    && permissions.data.permissions.some((grant) => grant.code === code && grant.allowed);
  const canRead = allowed('payment.read');
  const canWrite = allowed('payment.write');
  const { data: payment, isLoading, isError, error, refetch } = usePayment(paymentId, canRead);
  const history = usePaymentTransactions(paymentId, canRead && Boolean(payment));
  const markPaid = useMarkPaymentPaid(paymentId);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  useBreadcrumbLabel(routes.payments.detail(paymentId), payment?.paymentCode || 'Chi tiết thanh toán');

  const handleMarkPaid = async () => {
    if (!payment || !canRead || !canWrite || !canCollectCod(payment) || uncertain || lock.current) return;
    // Keep the opener focusable until confirmation closes; the lock blocks duplicate dialogs.
    lock.current = true;
    try {
      const ok = await confirm({
        title: 'Xác nhận đã thu tiền COD?',
        description: `Đơn ${payment.orderCode || payment.orderId} · ${formatMoney(payment.amount)}. Chỉ xác nhận sau khi có bằng chứng đã thu khoản này.`,
        confirmLabel: 'Xác nhận đã thu',
      });
      if (!ok) return;
      setBusy(true);

      const access = await permissions.refetch();
      const grants = access.data?.permissions ?? [];
      if (access.isError || !access.data?.active || !['payment.read', 'payment.write'].every((code) =>
        grants.some((grant) => grant.code === code && grant.allowed))) {
        toast.error('Không xác minh được quyền ghi nhận đã thu.');
        return;
      }
      const current = await refetch();
      if (current.isError || !current.data || !canCollectCod(current.data) ||
          current.data.id !== payment.id || current.data.orderId !== payment.orderId || current.data.amount !== payment.amount) {
        toast.warning('Khoản thanh toán đã thay đổi. Hãy kiểm tra lại trước khi thao tác.');
        return;
      }

      await markPaid.mutateAsync(payment.orderId);
      toast.success('Đã ghi nhận thu tiền COD.');
    } catch (cause) {
      if (cause instanceof AppError && cause.code === 'FORBIDDEN') {
        toast.error('Bạn không có quyền ghi nhận đã thu.');
        void permissions.refetch();
      } else {
        setUncertain(true);
        toast.warning('Chưa xác định được kết quả. Kiểm tra trạng thái trước khi thử lại.');
      }
      void refetch();
      void history.refetch();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const recheck = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const current = await refetch();
      const events = await history.refetch();
      if (current.isSuccess && events.isSuccess) setUncertain(false);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 px-4 py-5 sm:px-6">
        {permissions.isPending ? <SkeletonDetail /> : permissions.isError ? <ErrorCard message="Không xác minh được quyền thanh toán." onRetry={() => void permissions.refetch()} />
          : !canRead || forbidden ? <ErrorCard message="Bạn không có quyền xem khoản thanh toán này." />
            : isLoading ? <SkeletonDetail />
              : isError ? <ErrorCard message="Không tải được khoản thanh toán." onRetry={() => void refetch()} />
                : !payment ? <EmptyState icon={<CreditCard className="size-10" />} title="Không tìm thấy khoản thanh toán" action={{ label: 'Quay lại Thanh toán', onClick: () => navigate(routes.payments.list) }} />
                  : <>
                    <div className="flex min-w-0 items-start gap-3">
                      <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" onClick={() => navigate(routes.payments.list)} aria-label="Quay lại Thanh toán"><ArrowLeft className="size-4" /></Button>
                      <div className="min-w-0 flex-1">
                        <PageHeader title={payment.paymentCode || 'Chi tiết thanh toán'}
                          description={payment.orderCode ? `Đơn hàng ${payment.orderCode}` : undefined}
                          actions={<CopyValueButton value={payment.id} label="Sao chép mã định danh khoản thanh toán" />} />
                      </div>
                    </div>
                    <PaymentDetail payment={payment} transactions={history.data} transactionsLoading={history.isLoading}
                      transactionsError={history.isError} onRetryTransactions={() => void history.refetch()}
                      canCollect={canWrite && !uncertain} canLinkOrder={allowed('order.read')}
                      isMarkingPaid={busy || markPaid.isPending} onMarkPaid={() => void handleMarkPaid()}
                      audit={<PaymentAuditPanel key={`${permissions.data?.userId}:${payment.id}`} paymentId={payment.id} actorKey={String(permissions.data?.userId ?? '')} />}
                      notice={uncertain && <div role="status" className="space-y-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900">
                        <p>Chưa xác định được kết quả ghi nhận COD. Hãy đối chiếu trạng thái và lịch sử giao dịch.</p>
                        <Button type="button" size="sm" variant="secondary" isLoading={busy} onClick={() => void recheck()}>Kiểm tra trạng thái</Button>
                      </div>}
                    />
                    <RefundCasesPanel key={`${permissions.data?.userId}:${payment.id}:refund-cases`} paymentId={payment.id} paymentMethod={payment.method} />
                  </>}
      </div>
    </AdminLayout>
  );
}
