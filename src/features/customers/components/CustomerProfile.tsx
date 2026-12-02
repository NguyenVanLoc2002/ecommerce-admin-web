import type { ReactNode } from 'react';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { CustomerGenderBadge } from './CustomerBadges';
import type { AdminCustomer } from '../types/customer.types';
import { membershipTierLabels } from '../types/membership.types';

export function CustomerProfile({ customer }: { customer: AdminCustomer }) {
  const membership = customer.membership;

  return (
    <section
      aria-labelledby="customer-profile-heading"
      className="rounded-lg border border-gray-200 bg-white p-5"
    >
      <div className="mb-4 flex items-center gap-3">
        {customer.avatarUrl && (
          <img
            src={customer.avatarUrl}
            alt=""
            className="h-12 w-12 rounded-full border border-gray-200 object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        <h2 id="customer-profile-heading" className="text-base font-semibold text-gray-900">
          Profile information
        </h2>
      </div>
      <dl className="grid gap-x-8 gap-y-4 border-t border-gray-100 pt-4 sm:grid-cols-2 xl:grid-cols-3">
        <ProfileField label="First name">{customer.firstName}</ProfileField>
        <ProfileField label="Last name">{customer.lastName ?? 'Not provided'}</ProfileField>
        <ProfileField label="Email">{customer.email}</ProfileField>
        <ProfileField label="Phone number">{customer.phoneNumber ?? 'Not provided'}</ProfileField>
        <ProfileField label="Gender">
          <CustomerGenderBadge gender={customer.gender} />
        </ProfileField>
        <ProfileField label="Birth date">
          {customer.birthDate ? formatDate(customer.birthDate) : 'Not provided'}
        </ProfileField>
        <ProfileField label="Available points">
          {(membership?.availablePoints ?? customer.loyaltyPoints).toLocaleString('vi-VN')}
        </ProfileField>
        {membership && (
          <>
            <ProfileField label="Membership tier">
              {membershipTierLabels[membership.tier]}
            </ProfileField>
            <ProfileField label="Qualifying points">
              {membership.qualifyingPoints.toLocaleString('vi-VN')}
            </ProfileField>
            <ProfileField label="Tier progress">
              {membership.nextTier
                ? `${membership.progressPercent}% · ${membership.pointsToNextTier.toLocaleString('vi-VN')} points to ${membershipTierLabels[membership.nextTier]}`
                : 'Highest tier'}
            </ProfileField>
          </>
        )}
        <ProfileField label="Customer ID">{customer.id}</ProfileField>
        <ProfileField label="User ID">{customer.userId}</ProfileField>
        <ProfileField label="Created at">{formatDateTime(customer.createdAt)}</ProfileField>
        <ProfileField label="Updated at">{formatDateTime(customer.updatedAt)}</ProfileField>
      </dl>
    </section>
  );
}

function ProfileField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-gray-900">{children}</dd>
    </div>
  );
}
