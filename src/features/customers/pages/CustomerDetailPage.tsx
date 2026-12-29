import { useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Pencil, UserCircle } from 'lucide-react';
import { routes } from '@/constants/routes';
import { CustomerOrderHistory } from '@/features/orders';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { AdminLayout, PageHeader, useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { AppError } from '@/shared/types/api.types';
import { cn } from '@/shared/utils/cn';
import { formatDate } from '@/shared/utils/formatDate';
import { CustomerAddresses } from '../components/CustomerAddresses';
import { CustomerAvatar } from '../components/CustomerAvatar';
import { customerName } from '../components/customerDisplay';
import { CustomerStatusBadge } from '../components/CustomerBadges';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { CustomerMembership } from '../components/CustomerMembership';
import { CustomerProfile } from '../components/CustomerProfile';
import { CustomerReadGate, type CustomerAccess } from '../components/CustomerReadGate';
import { CustomerRowActions } from '../components/CustomerRowActions';
import { CustomerSummary } from '../components/CustomerSummary';
import { useCustomer } from '../hooks/useCustomer';
import type { AdminCustomer } from '../types/customer.types';
import { membershipTierLabels } from '../types/membership.types';

const CUSTOMER_ID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const TABS = [
  { id: 'profile', label: 'Hồ sơ' },
  { id: 'addresses', label: 'Địa chỉ' },
  { id: 'orders', label: 'Đơn hàng' },
  { id: 'summary', label: 'Tổng quan' },
  { id: 'membership', label: 'Hạng thành viên và điểm' },
] as const;

export function CustomerDetailPage() {
  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 p-4 sm:p-6">
        <CustomerReadGate>{(access) => <CustomerDetailContent {...access} />}</CustomerReadGate>
      </div>
    </AdminLayout>
  );
}

function CustomerDetailContent({ actorId, canWrite, canReadAddresses, canReadOrders, recheckWrite }: CustomerAccess) {
  const { customerId } = useParams<'customerId'>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const validId = customerId && CUSTOMER_ID_PATTERN.test(customerId) ? customerId : undefined;
  const { data: customer, isLoading, isError, error, refetch } = useCustomer(validId);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomer>();
  const activeTab = TABS.find(({ id }) => id === searchParams.get('tab'))?.id ?? 'profile';

  const state: unknown = location.state;
  const listSearch =
    typeof state === 'object' && state !== null &&
    'customerListSearch' in state && typeof state.customerListSearch === 'string'
      ? state.customerListSearch
      : '';
  const fromSegments =
    typeof state === 'object' && state !== null &&
    'fromCustomerSegments' in state && state.fromCustomerSegments === true;
  const returnPath = fromSegments ? routes.customers.segments : routes.customers.list;
  const errorCode = error instanceof AppError ? error.code : undefined;
  const forbidden = errorCode === 'FORBIDDEN';
  const notFound = !validId || (
    !forbidden && (errorCode === 'CUSTOMER_NOT_FOUND' || errorCode === 'NOT_FOUND' || customer?.isDeleted === true)
  );
  const profile = isError || notFound ? undefined : customer;
  const title = profile ? customerName(profile) : 'Chi tiết khách hàng';
  const tabLink = (tab: typeof TABS[number]['id']) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', tab);
    return { search: params.toString() };
  };

  useBreadcrumbLabel(location.pathname, title);

  return (
    <>
      <Link
        to={{ pathname: returnPath, search: listSearch }}
        replace
        className="inline-flex items-center gap-2 rounded-sm text-sm font-semibold text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {fromSegments ? 'Về phân khúc khách hàng' : 'Về danh sách khách hàng'}
      </Link>
      {isLoading ? (
        <div role="status" aria-label="Đang tải hồ sơ khách hàng"><SkeletonDetail /></div>
      ) : notFound || (!isError && !profile) ? (
        <EmptyState
          icon={<UserCircle className="size-10" />}
          title="Không tìm thấy khách hàng"
          message="Hồ sơ không tồn tại hoặc đã bị xóa."
        />
      ) : isError ? (
        <ErrorCard
          message={forbidden ? 'Bạn không có quyền xem hồ sơ này.' : 'Không tải được hồ sơ khách hàng.'}
          onRetry={forbidden ? undefined : () => void refetch()}
        />
      ) : profile && (
        <>
          <header className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-4 sm:p-5">
            <div className="flex min-w-0 flex-1 basis-64 items-start gap-3 sm:items-center sm:gap-4">
              <CustomerAvatar key={profile.id} customer={profile} className="size-12 text-sm sm:size-16 sm:text-lg" />
              <div className="min-w-0">
                <PageHeader title={title} className="[&_h1]:[overflow-wrap:anywhere]" />
                <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5">
                  <span className="min-w-0 break-all font-mono text-xs text-gray-600">{profile.id}</span>
                  <CopyValueButton value={profile.id} label="Sao chép mã" copiedLabel="Đã sao chép" />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <CustomerStatusBadge status={profile.status} />
                  {profile.membership && <span className="rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">
                    {membershipTierLabels[profile.membership.tier]}
                  </span>}
                  <span className="text-xs text-gray-600">Tham gia {formatDate(profile.createdAt)}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" leftIcon={<Pencil className="size-4" aria-hidden />} onClick={() => setEditingCustomer(profile)} disabled={!canWrite}>
                Sửa hồ sơ
              </Button>
              {canWrite && (
                <CustomerRowActions
                  key={profile.id} customer={profile} canWrite={canWrite} recheckWrite={recheckWrite}
                  listSearch={listSearch} placement="detail"
                  onEdit={setEditingCustomer} onStatusSaved={() => undefined}
                  onStatusConflict={() => undefined}
                />
              )}
            </div>
          </header>
          <nav aria-label="Chi tiết khách hàng" className="flex flex-wrap gap-x-3 gap-y-1 border-b border-line sm:gap-x-5">
            {TABS.map(({ id, label }) => (
              <Link
                key={id} to={tabLink(id)} state={state} replace
                aria-current={activeTab === id ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap border-b-2 px-2 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                  activeTab === id ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-600 hover:text-gray-900',
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          {activeTab === 'orders' && (canReadOrders
            ? <CustomerOrderHistory key={profile.id} customerId={profile.id} />
            : <ErrorCard message="Bạn không có quyền xem đơn hàng của khách này." />)}
          {activeTab === 'profile' && (
            <CustomerProfile
              customer={profile} canReadOrders={canReadOrders}
              membershipLink={<Link to={tabLink('membership')} state={state} replace
                className="text-sm font-semibold text-primary-700 hover:underline">Xem hạng và điểm của khách</Link>}
            />
          )}
          {activeTab === 'addresses' && (canReadAddresses
            ? <CustomerAddresses customerId={profile.id} />
            : <ErrorCard message="Bạn không có quyền xem địa chỉ của khách này." />)}
          {activeTab === 'summary' && <CustomerSummary customerId={profile.id} />}
          {activeTab === 'membership' && <CustomerMembership key={profile.id} customer={profile} actorId={actorId} canReadOrders={canReadOrders} />}
          {canWrite && editingCustomer?.id === profile.id && (
            <CustomerFormModal
              open customer={editingCustomer} recheckWrite={recheckWrite}
              onClose={() => setEditingCustomer(undefined)}
            />
          )}
        </>
      )}
    </>
  );
}
