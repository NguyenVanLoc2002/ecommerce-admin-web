import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useAuthStore } from '@/shared/stores/authStore';
import { useMarketingPermission } from '@/features/marketing/useMarketingPermission';
import { routes } from '@/constants/routes';
import { useVoucher } from '../hooks/useVoucher';
import { useVoucherUsages } from '../hooks/useVoucherUsages';
import { VoucherUsageTable } from '../components/VoucherUsageTable';
import { VoucherFacts, VoucherPanel } from '../components/VoucherPanel';
import { classifyVoucherWriteError, voucherDiscount, voucherEffect, voucherReadError } from '../lib/voucherModel';

const DEFAULT_FILTERS = { page: 0, size: 20, sort: 'createdAt,desc' };

export function VoucherUsagesPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const permission = useMarketingPermission('voucher');
  const role = useAuthStore((state) => state.role);
  // A global permission snapshot does not prove STAFF entitlement to the order's warehouse.
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const [filters, setFilters] = useTableFilters(DEFAULT_FILTERS);
  const voucherQuery = useVoucher(id);
  const voucher = voucherQuery.isSuccess ? voucherQuery.data : undefined;
  // usedAt is the response field; the persisted voucher-usage property is createdAt.
  const sort = filters.sort === 'createdAt,asc' ? filters.sort : DEFAULT_FILTERS.sort;
  const usageQuery = useVoucherUsages(voucher ? id : undefined, { ...filters, sort });
  const errorKind = classifyVoucherWriteError(voucherQuery.error);

  useBreadcrumbLabel(id ? routes.vouchers.edit(id) : undefined, voucher?.code);
  useBreadcrumbLabel(id ? routes.vouchers.usages(id) : undefined, 'Lượt sử dụng');
  const hasForbiddenHistory = usageQuery.isError && classifyVoucherWriteError(usageQuery.error) === 'forbidden';

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4" data-frame="IND-EX-VOU-002">
        <Link to={routes.vouchers.list} className="inline-flex items-center gap-2 text-sm font-medium text-primary-700">
          <ArrowLeft className="size-4" aria-hidden /> Về danh sách mã giảm giá
        </Link>
        <PageHeader title="Lượt sử dụng mã giảm giá" />
        {voucherQuery.isPending && <SkeletonTable rows={3} />}
        {voucherQuery.isError && (errorKind === 'missing' ? (
          <NotFoundState title="Không tìm thấy mã giảm giá" message={voucherReadError(voucherQuery.error)} />
        ) : (
          <ErrorCard message={voucherReadError(voucherQuery.error)}
            onRetry={errorKind === 'forbidden' ? undefined : () => void voucherQuery.refetch()} />
        ))}
        {hasForbiddenHistory && <ErrorCard message={voucherReadError(usageQuery.error)} />}
        {voucher && !hasForbiddenHistory && (
          <>
            <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4">
              <div className="min-w-0 space-y-1">
                <h2 className="break-words [overflow-wrap:anywhere] text-lg font-semibold text-ink">{voucher.code}</h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                  <span className="break-words [overflow-wrap:anywhere]">{voucher.promotionName}</span>
                  <Badge variant={voucher.active ? 'success' : 'default'}>{voucher.active ? 'Bật' : 'Tắt'}</Badge>
                  {voucher.active && <span>{voucherEffect(voucher)}</span>}
                </div>
              </div>
              {permission.canWrite && <Button variant="secondary" type="button" onClick={() => navigate(routes.vouchers.edit(voucher.id))}>Chỉnh sửa</Button>}
            </header>
            <div className="grid min-w-0 items-start gap-4 min-[1101px]:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
              <VoucherPanel title="Lịch sử sử dụng mã giảm giá">
                <p className="text-sm text-muted">Đã giảm là khoản tiền được lưu khi đặt đơn, không tính lại theo mức giảm hiện hành.</p>
                <VoucherUsageTable
                  data={usageQuery.isSuccess ? usageQuery.data : undefined}
                  isLoading={usageQuery.isPending}
                  error={usageQuery.error}
                  onRetry={() => void usageQuery.refetch()}
                  sort={sort}
                  onSortChange={(sort) => setFilters({ sort, page: 0 })}
                  onPageChange={(page) => setFilters({ page })}
                  onPageSizeChange={(size) => setFilters({ size, page: 0 })}
                  canOpenOrder={isAdmin && permission.hasPermission('order.read')}
                  canOpenCustomer={isAdmin && permission.hasPermission('customer.read')}
                />
              </VoucherPanel>
              <VoucherPanel title="Thông tin mã giảm giá">
                <VoucherFacts entries={[
                  ['Mức giảm hiện hành', voucherDiscount(voucher)],
                  ...(voucher.minimumOrderAmount != null ? [['Đơn tối thiểu', formatMoney(voucher.minimumOrderAmount)] as const] : []),
                  ['Đã sử dụng', `${voucher.usageCount} / ${voucher.usageLimit ?? '∞'}`],
                  ['Lượt tối đa mỗi khách', voucher.usageLimitPerUser ?? 'Không giới hạn'],
                  ['Bắt đầu', formatDateTime(voucher.startDate)],
                  ['Kết thúc', formatDateTime(voucher.endDate)],
                ]} />
              </VoucherPanel>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
