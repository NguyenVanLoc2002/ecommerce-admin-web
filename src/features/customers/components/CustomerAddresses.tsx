import { MapPin } from 'lucide-react';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { Badge } from '@/shared/components/ui/Badge';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { useCustomerAddresses } from '../hooks/useCustomerAddresses';
import type { CustomerAddress } from '../types/customer.types';

const ADDRESS_TYPE_LABELS: Record<CustomerAddress['addressType'], string> = {
  SHIPPING: 'Giao hàng',
  BILLING: 'Thanh toán',
  BOTH: 'Giao hàng và thanh toán',
};

export function CustomerAddresses({ customerId }: { customerId: string }) {
  const { data: addresses, isPending, isError, error, refetch } = useCustomerAddresses(customerId);
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  return (
    <section aria-label="Địa chỉ đã lưu hiện tại" className="min-w-0 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-ink">Địa chỉ đã lưu hiện tại</h2>
        <p className="mt-1 text-sm text-gray-600">
          Địa chỉ của đơn cũ được lưu lúc đặt hàng. Xem đơn trong tab Đơn hàng để đối chiếu.
        </p>
      </div>
      {isPending ? (
        <div role="status" aria-label="Đang tải địa chỉ đã lưu"><SkeletonDetail /></div>
      ) : isError ? (
        <ErrorCard
          message={forbidden ? 'Bạn không có quyền xem các địa chỉ này.' : 'Không tải được địa chỉ đã lưu.'}
          onRetry={forbidden ? undefined : () => void refetch()}
        />
      ) : addresses.length === 0 ? (
        <EmptyState icon={<MapPin className="size-10" />} title="Chưa có địa chỉ đã lưu" />
      ) : (
        <ul className="grid min-w-0 gap-4 lg:grid-cols-2">
          {addresses.map((address) => (
            <li key={address.id} className="min-w-0 rounded-xl border border-line bg-white [overflow-wrap:anywhere]">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <h3 className="min-w-0 text-sm font-bold text-ink">{address.label || ADDRESS_TYPE_LABELS[address.addressType]}</h3>
                {address.isDefault && <Badge variant="success">Mặc định</Badge>}
              </header>
              <div className="flex items-start gap-2 px-4 py-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden />
                <div className="min-w-0 space-y-1 text-sm">
                  <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-gray-700">
                    <strong className="font-semibold text-ink">{address.receiverName}</strong><span>{address.phoneNumber}</span>
                  </p>
                  <p className="text-gray-700">{address.fullAddress}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3 border-t border-line px-4 py-3">
                <AddressField label="Mã địa chỉ" value={address.id} />
                <AddressField label="Loại địa chỉ" value={ADDRESS_TYPE_LABELS[address.addressType]} />
                <AddressField label="Mã tỉnh / phường" value={address.provinceCode || address.wardCode
                  ? `${address.provinceCode ?? '—'} / ${address.wardCode ?? '—'}` : undefined} />
                <AddressField label="Mã bưu chính" value={address.postalCode} />
                <AddressField label="Ngày tạo" value={formatDateTime(address.createdAt)} />
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AddressField({ label, value }: { label: string; value?: string }) {
  return <div className="min-w-0"><dt className="text-xs text-gray-600">{label}</dt><dd className="mt-0.5 text-sm font-medium text-ink">{value || '—'}</dd></div>;
}
