import { useState, type ReactNode } from 'react';
import { ArrowLeft, Lock, Pencil, Unlock, UserCircle } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { AdminLayout, PageHeader, useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { AppError } from '@/shared/types/api.types';
import { cn } from '@/shared/utils/cn';
import { formatDateTime } from '@/shared/utils/formatDate';
import { UserRoleBadge, UserStatusBadge } from '../components/UserBadges';
import { UserFormModal } from '../components/UserFormModal';
import { useUser } from '../hooks/useUser';
import { useUserAccountActions, type UserAccountAction } from '../hooks/useUserAccountActions';
import { UserAccountActionDialog } from '../components/UserAccountActionDialog';
import { StaffHistoryTab } from '../components/StaffHistoryTab';
import { StaffPermissionsTab } from '../components/StaffPermissionsTab';

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const STAFF_TABS = [
  { id: 'profile', label: 'Hồ sơ' },
  { id: 'permissions', label: 'Phân quyền' },
  { id: 'history', label: 'Lịch sử' },
] as const;

export function UserDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const [search, setSearch] = useSearchParams();
  const activeTab = STAFF_TABS.find((tab) => tab.id === search.get('tab'))?.id ?? 'profile';
  const state: unknown = location.state;
  const [editingId, setEditingId] = useState<string>();
  const [accountAction, setAccountAction] = useState<{ id: string; action: UserAccountAction }>();
  const validId = id && UUID_PATTERN.test(id) ? id : undefined;
  const { data: user, isLoading, isError, error, refetch } = useUser(validId);
  const { canManage, statusAction } = useUserAccountActions(user);
  const errorCode = error instanceof AppError ? error.code : undefined;
  const title =
    user && !isError
      ? [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email
      : 'Chi tiết nhân viên';
  const staffListSearch =
    state && typeof state === 'object' && 'staffListSearch' in state ? state.staffListSearch : '';
  const listSearch =
    typeof staffListSearch === 'string' && staffListSearch.startsWith('?') ? staffListSearch : '';

  useBreadcrumbLabel(location.pathname, title);

  return (
    <AdminLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          replace
          to={{ pathname: routes.users.list, search: listSearch }}
          className="inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-gray-700 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Danh sách nhân viên
        </Link>
        <PageHeader
          title={title}
          className="[overflow-wrap:anywhere]"
          actions={
            user &&
            !isError && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Pencil className="h-4 w-4" aria-hidden />}
                  onClick={() => setEditingId(user.id)}
                >
                  Sửa hồ sơ
                </Button>
                {statusAction && (
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={
                      statusAction === 'lock' ? (
                        <Lock className="h-4 w-4" aria-hidden />
                      ) : (
                        <Unlock className="h-4 w-4" aria-hidden />
                      )
                    }
                    onClick={() => setAccountAction({ id: user.id, action: statusAction })}
                  >
                    {statusAction === 'lock' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                  </Button>
                )}
              </>
            )
          }
        />

        {user && !isError && (
          <nav
            aria-label="Chi tiết nhân viên"
            className="flex flex-wrap gap-x-5 border-b border-gray-200"
          >
            {STAFF_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-current={activeTab === tab.id ? 'page' : undefined}
                className={cn(
                  'border-b-2 px-1 py-2.5 text-sm font-medium focus-visible:outline-primary-500',
                  activeTab === tab.id
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-gray-600 hover:text-gray-900',
                )}
                onClick={() =>
                  setSearch(
                    (previous) => {
                      const next = new URLSearchParams(previous);
                      if (tab.id === 'profile') next.delete('tab');
                      else next.set('tab', tab.id);
                      return next;
                    },
                    { state },
                  )
                }
              >
                {tab.label}
              </button>
            ))}
          </nav>
        )}

        {isLoading ? (
          <div role="status" aria-label="Đang tải hồ sơ nhân viên">
            <SkeletonDetail />
          </div>
        ) : errorCode === 'FORBIDDEN' ? (
          <ErrorCard message="Bạn không có quyền xem tài khoản này." />
        ) : !validId || errorCode === 'USER_NOT_FOUND' || (!isError && !user) ? (
          <EmptyState
            icon={<UserCircle className="h-10 w-10" aria-hidden />}
            title="Không tìm thấy tài khoản nhân viên"
            message="Tài khoản không có trong danh sách nhân viên."
          />
        ) : isError ? (
          <ErrorCard message="Không tải được hồ sơ nhân viên." onRetry={() => void refetch()} />
        ) : (
          user &&
          (activeTab === 'permissions' ? (
            <StaffPermissionsTab key={user.id} user={user} />
          ) : activeTab === 'history' ? (
            <StaffHistoryTab key={user.id} userId={user.id} />
          ) : (
            <div className="grid gap-5 xl:grid-cols-2">
              {' '}
              <section className="rounded-lg border border-gray-200 bg-white">
                <h2 className="border-b border-gray-200 px-5 py-4 text-base font-semibold text-gray-900 sm:px-6">
                  Hồ sơ nhân viên
                </h2>
                <dl className="grid grid-cols-1 gap-x-8 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
                  <DetailItem label="Tên">{user.firstName || 'Chưa cung cấp'}</DetailItem>
                  <DetailItem label="Họ">{user.lastName || 'Chưa cung cấp'}</DetailItem>
                  <DetailItem label="Email">{user.email}</DetailItem>
                  <DetailItem label="Điện thoại">{user.phoneNumber || 'Chưa cung cấp'}</DetailItem>
                </dl>
              </section>{' '}
              <section className="rounded-lg border border-gray-200 bg-white">
                <h2 className="border-b border-gray-200 px-5 py-4 text-base font-semibold text-gray-900 sm:px-6">
                  Tài khoản
                </h2>
                <dl className="grid grid-cols-1 gap-x-8 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
                  <DetailItem label="Trạng thái">
                    <UserStatusBadge status={user.status} />
                  </DetailItem>
                  <DetailItem label="Vai trò">
                    {user.roles.length ? (
                      <ul className="flex flex-wrap gap-1.5">
                        {user.roles.map((role) => (
                          <li key={role}>
                            <UserRoleBadge role={role} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      'Chưa có vai trò'
                    )}
                  </DetailItem>
                  <DetailItem label="Ngày tạo">{formatDateTime(user.createdAt)}</DetailItem>
                  <DetailItem label="Mã tài khoản">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{user.id}</span>
                      <CopyValueButton value={user.id} label="Sao chép mã" />
                    </div>
                  </DetailItem>
                </dl>
              </section>
            </div>
          ))
        )}
      </div>
      {user && !isError && canManage && accountAction?.id === user.id && (
        <UserAccountActionDialog
          user={user}
          action={accountAction.action}
          onClose={() => setAccountAction(undefined)}
        />
      )}
      {user && !isError && editingId === user.id && (
        <UserFormModal key={user.id} user={user} onClose={() => setEditingId(undefined)} />
      )}
    </AdminLayout>
  );
}

function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-medium text-gray-600">{label}</dt>
      <dd className="mt-1 break-words text-sm text-gray-900">{children}</dd>
    </div>
  );
}
