import { ArrowLeft, FileText } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { TaxInvoiceDocuments } from '../components/TaxInvoiceDocuments';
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
import { VoidInvoiceModal } from '../components/VoidInvoiceModal';
import { InvoiceView } from '../components/InvoiceView';
import { useInvoice } from '../hooks/useInvoice';
import { useUpdateInvoiceStatus } from '../hooks/useUpdateInvoiceStatus';

export function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const invoiceId = id ?? '';
  const { data: permission } = useStaffSessionPermissions();
  const allows = (code: string) => permission?.active === true && permission.permissions.some((grant) => grant.code === code && grant.allowed);
  const canViewTax = allows('invoice.tax.read');
  const canWriteTax = allows('invoice.tax.write');
  const canWrite = allows('invoice.write');
  const mutationLock = useRef(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [uncertainInvoiceId, setUncertainInvoiceId] = useState<string>();

  const { data: invoice, isLoading, isError, error, refetch } = useInvoice(invoiceId);
  const updateInvoiceStatus = useUpdateInvoiceStatus(invoiceId);
  const isNotFound = error instanceof AppError && error.code === 'INVOICE_NOT_FOUND';

  useBreadcrumbLabel(
    routes.invoices.detail(invoiceId),
    isLoading ? 'Đang tải…' : (invoice?.invoiceCode ?? 'Không tìm thấy'),
  );

  const handleStatusUpdate = async (note: string) => {
    if (!canWrite || invoice?.status !== 'ISSUED' || uncertainInvoiceId === invoiceId || updateInvoiceStatus.isPending || mutationLock.current) {
      return;
    }

    mutationLock.current = true;
    try {
      await updateInvoiceStatus.mutateAsync({ status: 'VOIDED', notes: note });
      toast.success('Đã vô hiệu hóa đơn.');
      setStatusModalOpen(false);
    } catch (error) {
      if (error instanceof AppError) {
        toast.error(getWave3AdminErrorMessage(error, 'Không thể hủy hiệu lực hóa đơn.'));

        if (error.code === 'INVOICE_STATUS_INVALID' || isConcurrencyErrorCode(error.code)) {
          void refetch();
        }
      } else {
        setUncertainInvoiceId(invoiceId);
        setStatusModalOpen(false);
        void refetch();
        toast.warning('Chưa xác nhận được kết quả. Kiểm tra lại trạng thái hóa đơn trước khi thao tác lại.');
      }
    } finally {
      mutationLock.current = false;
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

  if (isNotFound) {
    return (
      <AdminLayout>
        <div className="p-6">
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title="Không tìm thấy hóa đơn"
            message="Hóa đơn không tồn tại hoặc không còn khả dụng."
            action={{
              label: 'Về danh sách hóa đơn',
              onClick: () => navigate(routes.invoices.list),
            }}
          />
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

  if (!invoice) {
    return (
      <AdminLayout>
        <div className="p-6">
          <EmptyState
            icon={<FileText className="h-10 w-10" />}
            title="Không tìm thấy hóa đơn"
            message="Hóa đơn không tồn tại hoặc không còn khả dụng."
            action={{
              label: 'Về danh sách hóa đơn',
              onClick: () => navigate(routes.invoices.list),
            }}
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
            onClick={() => navigate(routes.invoices.list)}
            aria-label="Về danh sách hóa đơn"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <PageHeader
            title={invoice.invoiceCode}
            description={
              invoice.customerName
                ? `${invoice.customerName} · Đơn #${invoice.orderCode}`
                : `Đơn #${invoice.orderCode}`
            }
            actions={
              <>
                <CopyValueButton value={invoice.id} label="Sao chép ID hóa đơn" />
              </>
            }
          />
        </div>

        {uncertainInvoiceId === invoiceId && invoice.status === 'ISSUED' && (
          <div className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm">
            <p role="status">Chưa rõ kết quả yêu cầu vô hiệu hóa. Đối chiếu trạng thái hiện tại trước khi thử lại.</p>
            <Button type="button" variant="link" onClick={() => {
              void refetch().then((result) => { if (result.isSuccess) setUncertainInvoiceId(undefined); });
            }}>Tải lại để đối chiếu</Button>
          </div>
        )}
        <InvoiceView
          invoice={invoice}
          canVoid={canWrite && uncertainInvoiceId !== invoiceId}
          canReadOrder={allows('order.read')}
          taxDocuments={canViewTax ? <TaxInvoiceDocuments invoiceId={invoiceId} canWrite={canWriteTax} /> : null}
          isUpdatingStatus={updateInvoiceStatus.isPending}
          onUpdateStatus={() => setStatusModalOpen(true)}
        />
      </div>

      <VoidInvoiceModal
        open={canWrite && invoice.status === 'ISSUED' && statusModalOpen}
        invoiceCode={invoice.invoiceCode}
        onClose={() => setStatusModalOpen(false)}
        isSubmitting={updateInvoiceStatus.isPending}
        onSubmit={(note) => void handleStatusUpdate(note)}
      />
    </AdminLayout>
  );
}
