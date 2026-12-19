import { Award } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { useAuthStore } from '@/shared/stores/authStore';
import { firstMembershipPage, useMembershipHistory } from '../hooks/useCustomerMembership';
import type { AdminCustomer } from '../types/customer.types';
import { membershipTierLabels } from '../types/membership.types';
import { MembershipAdjustments } from './MembershipAdjustments';
import { MembershipHistory } from './MembershipHistory';
import { formatMembershipTime, formatPoints } from './membershipFormatting';

export function CustomerMembership({ customer, canReadOrders }: { customer: AdminCustomer; canReadOrders: boolean }) {
  const canAdjust = usePermission('membership', 'adjust');
  const actorId = useAuthStore((state) => state.user?.id == null ? undefined : String(state.user.id));
  const membership = customer.membership;
  const latest = useMembershipHistory(customer.id, firstMembershipPage, !!membership && !customer.isDeleted);
  const occurredAt = latest.isSuccess ? latest.data.items[0]?.occurredAt : undefined;

  return (
    <div className="min-w-0 space-y-4">
      <section aria-label="Tổng quan thành viên" className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
        <div className="grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0 bg-primary-50 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-white p-2 text-primary-700"><Award size={20} aria-hidden /></span>
              <div>
                <p className="text-sm text-gray-600">Hạng thành viên</p>
                <h2 className="text-xl font-semibold text-gray-900">
                  {membership ? membershipTierLabels[membership.tier] : 'Chưa có dữ liệu hạng'}
                </h2>
              </div>
            </div>
            {membership?.nextTier ? (
              <div className="mt-4 space-y-1.5">
                <label className="flex flex-wrap justify-between gap-1 text-sm font-semibold" htmlFor="membership-progress">
                  <span>Tiến độ lên hạng {membershipTierLabels[membership.nextTier]}</span>
                  <span>{formatPoints(membership.progressPercent)}%</span>
                </label>
                <progress
                  id="membership-progress"
                  value={membership.progressPercent}
                  max={100}
                  className="block h-2 w-full overflow-hidden rounded-full accent-primary-600 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-primary-100 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary-600"
                />
                <div className="flex flex-wrap justify-between gap-1 text-xs text-gray-600">
                  <span>{formatPoints(membership.qualifyingPoints)} điểm xét hạng</span>
                  <span>Còn {formatPoints(membership.pointsToNextTier)} điểm</span>
                </div>
              </div>
            ) : membership ? (
              <p className="mt-3 text-sm font-medium text-primary-800">Đã đạt hạng cao nhất.</p>
            ) : (
              <p className="mt-3 text-sm text-gray-600">Chỉ có số dư điểm từ hệ thống cũ.</p>
            )}
          </div>
          <dl className="grid min-w-0 grid-cols-2 items-center gap-3 p-4 sm:p-5">
            <div className="min-w-0">
              <dt className="text-sm text-gray-600">Điểm khả dụng</dt>
              <dd className="mt-1 break-all text-xl font-semibold tabular-nums sm:text-2xl">
                {formatPoints(membership?.availablePoints ?? customer.loyaltyPoints)}
              </dd>
            </div>
            {membership && (
              <div className="min-w-0">
                <dt className="text-sm text-gray-600">Điểm xét hạng</dt>
                <dd className="mt-1 break-all text-xl font-semibold tabular-nums sm:text-2xl">
                  {formatPoints(membership.qualifyingPoints)}
                </dd>
              </div>
            )}
          </dl>
        </div>
        {membership && !customer.isDeleted && (
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-2 border-t border-line px-4 py-3 text-sm text-gray-600 sm:px-5">
            <p>
              Giao dịch điểm gần nhất:{' '}
              {occurredAt ? <time dateTime={occurredAt}>{formatMembershipTime(occurredAt)}</time> :
                latest.isLoading ? 'Đang tải…' : 'Không có dữ liệu'}
            </p>
            {latest.isSuccess && (
              <Link className="font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500"
                to={`${routes.loyalty.redemptions}?customerId=${encodeURIComponent(customer.id)}`}>
                Lượt đổi của khách
              </Link>
            )}
          </div>
        )}
      </section>
      <MembershipHistory key={`history:${actorId ?? ''}:${customer.id}`} customerId={customer.id} canReadOrders={canReadOrders} />
      {canAdjust && actorId && !customer.isDeleted && (
        <MembershipAdjustments key={`adjust:${actorId}:${customer.id}`} customer={customer} actorId={actorId} />
      )}
    </div>
  );
}
