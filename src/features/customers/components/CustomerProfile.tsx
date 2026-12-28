import type { ReactNode } from 'react';
import { Award, BadgeCheck, UserRound } from 'lucide-react';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { CustomerLatestOrder } from '@/features/orders';
import { CustomerGenderBadge } from './CustomerBadges';
import { customerName } from './customerDisplay';
import type { AdminCustomer } from '../types/customer.types';
import { membershipTierLabels } from '../types/membership.types';

const points = (value: number) => value.toLocaleString('vi-VN');

export function CustomerProfile({ customer, canReadOrders, membershipLink }: {
  customer: AdminCustomer;
  canReadOrders: boolean;
  membershipLink: ReactNode;
}) {
  const membership = customer.membership;

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <ProfileCard title="Thông tin cá nhân" icon={<UserRound className="size-4 text-primary-700" aria-hidden />}>
          <ProfileField label="Họ và tên">{customerName(customer)}</ProfileField>
          <ProfileField label="Giới tính"><CustomerGenderBadge gender={customer.gender} /></ProfileField>
          <ProfileField label="Email">{customer.email}</ProfileField>
          <ProfileField label="Điện thoại">{customer.phoneNumber ?? 'Chưa cung cấp'}</ProfileField>
          <ProfileField label="Ngày sinh">{customer.birthDate ? formatDate(customer.birthDate) : 'Chưa cung cấp'}</ProfileField>
        </ProfileCard>
        <ProfileCard title="Tài khoản và hệ thống" icon={<BadgeCheck className="size-4 text-primary-700" aria-hidden />}>
          <ProfileField label="Mã khách hàng" mono>{customer.id}</ProfileField>
          <ProfileField label="Mã tài khoản" mono>{customer.userId}</ProfileField>
          <ProfileField label="Ngày tạo"><time dateTime={customer.createdAt}>{formatDateTime(customer.createdAt)}</time></ProfileField>
          <ProfileField label="Cập nhật gần nhất"><time dateTime={customer.updatedAt}>{formatDateTime(customer.updatedAt)}</time></ProfileField>
        </ProfileCard>
      </div>
      <aside className="min-w-0 space-y-4" aria-label="Hạng thành viên và đơn hàng gần nhất">
        <section className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="space-y-3 bg-primary-50 p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-primary-700">
                <Award className="size-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-xs font-semibold text-gray-600">Hạng thành viên</h2>
                <p className="text-lg font-bold text-ink">{membership ? membershipTierLabels[membership.tier] : 'Chưa xác định'}</p>
              </div>
            </div>
            {membership && (membership.nextTier ? (
              <div className="space-y-1">
                <div className="flex flex-wrap justify-between gap-1 text-xs font-semibold">
                  <span>Tiến độ lên hạng {membershipTierLabels[membership.nextTier]}</span>
                  <span>{points(membership.progressPercent)}%</span>
                </div>
                <progress
                  aria-label={`Tiến độ lên hạng ${membershipTierLabels[membership.nextTier]}`}
                  className="block h-2 w-full overflow-hidden rounded-full bg-primary-100 [&::-moz-progress-bar]:bg-primary-600 [&::-webkit-progress-bar]:bg-primary-100 [&::-webkit-progress-value]:bg-primary-600"
                  value={membership.progressPercent} max={100}
                />
                <p className="text-xs text-gray-600">Còn {points(membership.pointsToNextTier)} điểm xét hạng.</p>
              </div>
            ) : <p className="text-xs font-medium text-gray-700">Đã đạt hạng cao nhất</p>)}
          </div>
          <dl className="grid grid-cols-2 gap-3 border-b border-line p-4">
            <ProfileField label={membership ? 'Điểm khả dụng' : 'Điểm đã lưu'}>
              <span className="text-lg font-bold tabular-nums">{points(membership?.availablePoints ?? customer.loyaltyPoints)}</span>
            </ProfileField>
            {membership && (
              <ProfileField label="Điểm xét hạng">
                <span className="text-lg font-bold tabular-nums">{points(membership.qualifyingPoints)}</span>
              </ProfileField>
            )}
          </dl>
          <div className="px-4 py-2.5 text-right">{membershipLink}</div>
        </section>
        {canReadOrders && <CustomerLatestOrder customerId={customer.id} />}
      </aside>
    </div>
  );
}

function ProfileCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-white">
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-base font-bold text-ink">
        {icon}{title}
      </h2>
      <dl className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function ProfileField({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-gray-600">{label}</dt>
      <dd className={`mt-0.5 text-sm font-semibold text-ink [overflow-wrap:anywhere] ${mono ? 'font-mono' : ''}`}>{children}</dd>
    </div>
  );
}
