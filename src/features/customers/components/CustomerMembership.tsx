import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { usePermission } from '@/constants/permissions';
import { firstMembershipPage, useMembershipHistory } from '../hooks/useCustomerMembership';
import type { AdminCustomer } from '../types/customer.types';
import { membershipTierLabels } from '../types/membership.types';
import { MembershipAdjustments } from './MembershipAdjustments';
import { MembershipHistory } from './MembershipHistory';
import { formatMembershipTime, formatPoints } from './membershipFormatting';

export function CustomerMembership({ customer }: { customer: AdminCustomer }) {
  const canAdjust = usePermission('membership', 'adjust');
  const latest = useMembershipHistory(
    customer.id,
    firstMembershipPage,
    canAdjust || !!customer.membership,
  );
  const membership = customer.membership;
  const occurredAt = latest.isSuccess ? latest.data.items[0]?.occurredAt : undefined;

  return (
    <div className="space-y-5">
      <section aria-labelledby="membership-heading" className="rounded-lg border bg-white p-5">
        <h2 id="membership-heading" className="text-base font-semibold text-gray-900">
          Membership overview
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-sm text-gray-500">Available points</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">
              {formatPoints(membership?.availablePoints ?? customer.loyaltyPoints)}
            </dd>
          </div>
          {membership && (
            <>
              <div>
                <dt className="text-sm text-gray-500">Qualifying points</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">
                  {formatPoints(membership.qualifyingPoints)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500">Current tier</dt>
                <dd className="mt-1 text-xl font-semibold">
                  {membershipTierLabels[membership.tier]}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500">Latest points activity (ICT)</dt>
                <dd className="mt-1 text-sm font-medium">
                  {occurredAt ? (
                    <time dateTime={occurredAt}>{formatMembershipTime(occurredAt)}</time>
                  ) : latest.isLoading ? (
                    'Loading…'
                  ) : (
                    'Unavailable'
                  )}
                </dd>
              </div>
            </>
          )}
        </dl>
        {membership ? (
          <div className="mt-4 border-t pt-4 text-sm">
            {membership.nextTier ? (
              <>
                <label className="font-medium" htmlFor="membership-progress">
                  {membership.progressPercent}% · {formatPoints(membership.pointsToNextTier)} points
                  to {membershipTierLabels[membership.nextTier]}
                </label>
                <progress
                  id="membership-progress"
                  value={membership.progressPercent}
                  max={100}
                  className="mt-2 block h-2 w-full accent-primary-600"
                />
              </>
            ) : (
              <p className="font-medium">Highest tier reached</p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-gray-600">Only the legacy points balance is available.</p>
        )}
      </section>
      <MembershipHistory customerId={customer.id} />
      {canAdjust && latest.isLoading && <SkeletonTable rows={2} />}
      {canAdjust && latest.isSuccess && <MembershipAdjustments customerId={customer.id} />}
    </div>
  );
}
