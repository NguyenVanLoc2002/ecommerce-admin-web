import { useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, UserCircle } from 'lucide-react';
import { usePermission } from '@/constants/permissions';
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
import { CustomerAddresses } from '../components/CustomerAddresses';
import { CustomerStatusBadge } from '../components/CustomerBadges';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { CustomerMembership } from '../components/CustomerMembership';
import { CustomerProfile } from '../components/CustomerProfile';
import { CustomerSummary } from '../components/CustomerSummary';
import { useCustomer } from '../hooks/useCustomer';
import type { AdminCustomer } from '../types/customer.types';

const CUSTOMER_ID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'addresses', label: 'Addresses' },
  { id: 'orders', label: 'Orders' },
  { id: 'summary', label: 'Purchase summary' },
  { id: 'membership', label: 'Membership' },
] as const;

export function CustomerDetailPage() {
  const { customerId } = useParams<'customerId'>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const canWrite = usePermission('customers', 'write');
  const validId = customerId && CUSTOMER_ID_PATTERN.test(customerId) ? customerId : undefined;
  const { data: customer, isLoading, isError, error, refetch } = useCustomer(validId);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomer>();
  const activeTab = TABS.find(({ id }) => id === searchParams.get('tab'))?.id ?? 'profile';

  const state: unknown = location.state;
  const listSearch =
    typeof state === 'object' &&
    state !== null &&
    'customerListSearch' in state &&
    typeof state.customerListSearch === 'string'
      ? state.customerListSearch
      : '';
  const fromSegments =
    typeof state === 'object' &&
    state !== null &&
    'fromCustomerSegments' in state &&
    state.fromCustomerSegments === true;
  const returnPath = fromSegments ? routes.customers.segments : routes.customers.list;
  const errorCode = error instanceof AppError ? error.code : undefined;
  const notFound =
    !validId ||
    errorCode === 'CUSTOMER_NOT_FOUND' ||
    errorCode === 'NOT_FOUND' ||
    customer?.isDeleted === true;
  const profile = isError || notFound ? undefined : customer;
  const title = profile
    ? [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || profile.email
    : 'Customer details';

  useBreadcrumbLabel(location.pathname, title);

  return (
    <AdminLayout>
      <div className="space-y-5 p-4 sm:p-6">
        <Link
          to={{ pathname: returnPath, search: listSearch }}
          replace
          className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {fromSegments ? 'Back to customer segmentation' : 'Back to customers'}
        </Link>
        <PageHeader
          title={title}
          actions={
            profile && (
              <>
                <CustomerStatusBadge status={profile.status} />
                <CopyValueButton value={profile.id} label="Copy ID" />
                <Button
                  size="sm"
                  onClick={() => setEditingCustomer(profile)}
                  disabled={!canWrite}
                  title={canWrite ? undefined : 'Requires Admin role'}
                >
                  Edit profile
                </Button>
              </>
            )
          }
        />
        {isLoading ? (
          <div role="status" aria-label="Loading customer profile">
            <SkeletonDetail />
          </div>
        ) : notFound || (!isError && !profile) ? (
          <EmptyState
            icon={<UserCircle className="h-10 w-10" />}
            title="Customer not found"
            message="This profile does not exist or has been deleted."
          />
        ) : isError ? (
          <div role="alert">
            {errorCode === 'FORBIDDEN' ? (
              <ErrorCard message="You do not have permission to view this customer." />
            ) : (
              <ErrorCard
                message="Could not load the customer profile."
                onRetry={() => void refetch()}
              />
            )}
          </div>
        ) : (
          profile && (
            <>
              <nav
                aria-label="Customer details"
                className="flex flex-wrap gap-x-5 gap-y-2 border-b border-gray-200"
              >
                {TABS.map(({ id, label }) => {
                  const params = new URLSearchParams(searchParams);
                  params.set('tab', id);
                  return (
                    <Link
                      key={id}
                      to={{ search: params.toString() }}
                      state={state}
                      replace
                      aria-current={activeTab === id ? 'page' : undefined}
                      className={cn(
                        'border-b-2 px-1 pb-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                        activeTab === id
                          ? 'border-primary-600 text-primary-700'
                          : 'border-transparent text-gray-600 hover:text-gray-900',
                      )}
                    >
                      {label}
                    </Link>
                  );
                })}
              </nav>
              {activeTab === 'orders' && (
                <CustomerOrderHistory key={profile.id} customerId={profile.id} />
              )}
              {activeTab === 'profile' && <CustomerProfile customer={profile} />}
              {activeTab === 'addresses' && <CustomerAddresses customerId={profile.id} />}
              {activeTab === 'summary' && <CustomerSummary customerId={profile.id} />}
              {activeTab === 'membership' && (
                <CustomerMembership key={profile.id} customer={profile} />
              )}
              {canWrite && editingCustomer?.id === profile.id && (
                <CustomerFormModal
                  open
                  customer={editingCustomer}
                  onClose={() => setEditingCustomer(undefined)}
                />
              )}
            </>
          )
        )}
      </div>
    </AdminLayout>
  );
}
