import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { useMarketingPermission } from '@/features/marketing/useMarketingPermission';
import { routes } from '@/constants/routes';
import { useVoucher } from '../hooks/useVoucher';
import { VoucherForm } from '../components/VoucherForm';
import { classifyVoucherWriteError, voucherReadError } from '../lib/voucherModel';

export function VoucherEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const permission = useMarketingPermission('voucher');
  const voucherQuery = useVoucher(id);
  const [recordEpoch, setRecordEpoch] = useState(0);
  const voucher = voucherQuery.isSuccess ? voucherQuery.data : undefined;
  const errorKind = classifyVoucherWriteError(voucherQuery.error);
  const title = id ? 'Chỉnh sửa mã giảm giá' : 'Tạo mã giảm giá';
  useBreadcrumbLabel(id ? routes.vouchers.edit(id) : undefined, voucher?.code);

  const handleBack = () => {
    navigate(routes.vouchers.list);
  };

  const reconcile = async () => {
    if (!id) { handleBack(); return; }
    const result = await voucherQuery.refetch();
    if (result.isSuccess) setRecordEpoch((epoch) => epoch + 1);
  };

  return (
    <AdminLayout>
      <div data-frame={id ? 'IND-EX-VOU-004' : 'IND-EX-VOU-003'} className="min-w-0 space-y-4">
        <Link to={routes.vouchers.list} className="inline-flex items-center gap-2 text-sm font-medium text-primary-700">
          <ArrowLeft className="size-4" aria-hidden /> Về danh sách mã giảm giá
        </Link>
        <PageHeader title={title} />
        {id && voucherQuery.isPending && <SkeletonTable rows={4} />}
        {id && voucherQuery.isError && (errorKind === 'missing' ? (
          <NotFoundState title="Không tìm thấy mã giảm giá" message={voucherReadError(voucherQuery.error)} />
        ) : (
          <ErrorCard message={voucherReadError(voucherQuery.error)}
            onRetry={errorKind === 'forbidden' ? undefined : () => void reconcile()} />
        ))}
        {voucher && (
          <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4">
            <div className="min-w-0 space-y-1">
              <h2 className="break-words [overflow-wrap:anywhere] text-lg font-semibold text-ink">{voucher.code}</h2>
              <Badge variant={voucher.active ? 'success' : 'default'}>{voucher.active ? 'Bật' : 'Tắt'}</Badge>
            </div>
            <Button variant="secondary" type="button" onClick={() => navigate(routes.vouchers.usages(voucher.id))}>Lượt sử dụng</Button>
          </header>
        )}
        {(!id || voucher) && (
          <VoucherForm
            key={`${id ?? 'new'}:${recordEpoch}`}
            voucher={voucher}
            canWrite={permission.canWrite}
            canReadPromotion={permission.hasPermission('promotion.read')}
            recheckWrite={permission.recheckWrite}
            onSuccess={handleBack}
            onCancel={handleBack}
            onReconcile={() => void reconcile()}
          />
        )}
      </div>
    </AdminLayout>
  );
}
