import { MapPin } from 'lucide-react';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { Badge } from '@/shared/components/ui/Badge';
import { AppError } from '@/shared/types/api.types';
import { useCustomerAddresses } from '../hooks/useCustomerAddresses';
import type { CustomerAddress } from '../types/customer.types';

const ADDRESS_TYPE_LABELS: Record<CustomerAddress['addressType'], string> = {
  SHIPPING: 'Shipping',
  BILLING: 'Billing',
  BOTH: 'Shipping and billing',
};

export function CustomerAddresses({ customerId }: { customerId: string }) {
  const { data: addresses, isPending, isError, error, refetch } = useCustomerAddresses(customerId);
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  return (
    <section aria-label="Current saved addresses" className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Current saved addresses</h2>
        <p className="mt-1 text-sm text-gray-600">
          For the shipping address used at checkout, open the order in the Orders tab.
        </p>
      </div>
      {isPending ? (
        <div role="status" aria-label="Loading saved addresses">
          <SkeletonDetail />
        </div>
      ) : isError ? (
        <div role="alert">
          <ErrorCard
            message={
              forbidden
                ? 'You do not have permission to view these addresses.'
                : 'Could not load saved addresses.'
            }
            onRetry={forbidden ? undefined : () => void refetch()}
          />
        </div>
      ) : addresses.length === 0 ? (
        <EmptyState icon={<MapPin className="h-10 w-10" />} title="No saved addresses" />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {addresses.map((address) => (
            <li
              key={address.id}
              className="min-w-0 space-y-2 break-words rounded-lg border border-gray-200 bg-white p-4"
            >
              <div className="flex flex-wrap gap-2">
                <Badge>{address.label || ADDRESS_TYPE_LABELS[address.addressType]}</Badge>
                {address.isDefault && <Badge variant="primary">Default</Badge>}
              </div>
              <p className="text-sm font-semibold text-gray-900">{address.receiverName}</p>
              <p className="text-sm text-gray-700">{address.phoneNumber}</p>
              <p className="text-sm text-gray-700">{address.fullAddress}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
