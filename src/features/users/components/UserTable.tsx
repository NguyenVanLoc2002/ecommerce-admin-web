import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Plus, SlidersHorizontal, Users } from 'lucide-react';
import { routes } from '@/constants/routes';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { Button } from '@/shared/components/ui/Button';
import { formatDateTime } from '@/shared/utils/formatDate';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { AdminUser, AdminUserListParams } from '../types/user.types';
import { UserRoleBadge, UserStatusBadge } from './UserBadges';
import { UserRowActions } from './UserRowActions';

interface UserTableProps {
  data: PaginatedResponse<AdminUser> | undefined;
  isLoading: boolean;
  isError: boolean;
  isSearching?: boolean;
  onRetry: () => void;
  filters: AdminUserListParams;
  onFiltersChange: (updates: Partial<AdminUserListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
  onCreate: () => void;
  onView: (user: AdminUser) => void;
}

function formatName(user: AdminUser) {
  const fullName = `${user.firstName} ${user.lastName ?? ''}`.trim();
  return fullName || user.email;
}

export function UserTable({
  data,
  isLoading,
  isError,
  isSearching,
  onRetry,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  onOpenFilters,
  onCreate,
  onView,
}: UserTableProps) {
  const { search } = useLocation();
  const activeFilterCount = [
    filters.email,
    filters.phoneNumber,
    filters.status,
    filters.role,
  ].filter((value) => value !== undefined && value !== '').length;

  const columns = useMemo<ColumnDef<AdminUser>[]>(
    () => [
      {
        id: 'name',
        header: 'Họ tên',
        cell: ({ row }) => (
          <Link
            to={routes.users.detail(row.original.id)}
            state={{ staffListSearch: search }}
            onClick={(event) => event.stopPropagation()}
            className="block truncate rounded-sm text-sm font-semibold text-gray-900 hover:text-primary-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
          >
            {formatName(row.original)}
          </Link>
        ),
      },
      {
        id: 'email',
        header: 'Email',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="truncate font-medium text-gray-700">{row.original.email}</span>
        ),
      },
      {
        id: 'phoneNumber',
        header: 'Điện thoại',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-sm text-gray-700">
            {row.original.phoneNumber ?? 'Chưa cung cấp'}
          </span>
        ),
      },
      {
        id: 'roles',
        header: 'Vai trò',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            {row.original.roles.map((role) => (
              <UserRoleBadge key={role} role={role} />
            ))}
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        enableSorting: true,
        cell: ({ row }) => <UserStatusBadge status={row.original.status} />,
      },
      {
        id: 'createdAt',
        header: 'Ngày tạo',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-gray-500">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        className: 'w-12',
        cell: ({ row }) => <UserRowActions user={row.original} onView={onView} />,
      },
    ],
    [onView, search],
  );

  if (isLoading) {
    return <SkeletonTable rows={8} />;
  }

  if (isError) {
    return <ErrorCard onRetry={onRetry} />;
  }

  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined, page: 0 })}
        searchPlaceholder="Search staff by name, email, or phone..."
        isSearching={isSearching}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenFilters}
              leftIcon={<SlidersHorizontal className="h-4 w-4" />}
            >
              Bộ lọc
              {activeFilterCount > 0 && (
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            <Button size="sm" onClick={onCreate} leftIcon={<Plus className="h-4 w-4" />}>
              Thêm nhân viên
            </Button>
          </>
        }
      />

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        sort={sort}
        onSortChange={onSortChange}
        onRowClick={onView}
        emptyState={
          <EmptyState
            icon={<Users className="h-10 w-10" />}
            title="Không tìm thấy nhân viên"
            message="Try adjusting your filters or create a new staff member."
            action={{ label: 'Thêm nhân viên', onClick: onCreate }}
          />
        }
      />

      {data && data.totalPages > 1 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page })}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}
