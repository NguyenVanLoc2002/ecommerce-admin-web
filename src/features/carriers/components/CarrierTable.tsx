import { useMemo, useState } from 'react';
import { Plus, Truck } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { Select } from '@/shared/components/ui/Select';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { cn } from '@/shared/utils/cn';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import type { Carrier, CarrierListParams } from '../types/carrier.types';
import { CARRIER_PROVIDER_TYPE_VALUES } from '../types/carrier.types';
import { CarrierConnectionBadge } from './CarrierConnectionBadge';
import { CarrierRowActions } from './CarrierRowActions';

const PROVIDER_OPTIONS = [
  { value: '', label: 'Tất cả loại' },
  ...CARRIER_PROVIDER_TYPE_VALUES.map((providerType) => ({
    value: providerType,
    label: formatEnumLabel(providerType),
  })),
];

const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

const CONFIG_OPTIONS = [
  { value: '', label: 'Tất cả cấu hình' },
  { value: 'true', label: 'Đã bật' },
  { value: 'false', label: 'Đã tắt' },
];

const AVATAR_PALETTE = [
  'bg-sky-50 text-sky-700 ring-sky-100',
  'bg-emerald-50 text-emerald-700 ring-emerald-100',
  'bg-amber-50 text-amber-700 ring-amber-100',
  'bg-rose-50 text-rose-700 ring-rose-100',
  'bg-indigo-50 text-indigo-700 ring-indigo-100',
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

function paletteIndex(name: string) {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }

  return hash % AVATAR_PALETTE.length;
}

function CarrierAvatar({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(logoUrl) && !failed;

  if (showImage) {
    return (
      <img
        src={logoUrl ?? ''}
        alt={name}
        className="h-9 w-9 shrink-0 rounded-md border border-gray-100 bg-white object-contain p-0.5"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      aria-hidden
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-xs font-bold ring-1 ring-inset',
        AVATAR_PALETTE[paletteIndex(name)],
      )}
    >
      {initials(name)}
    </div>
  );
}

function countSavedSecrets(carrier: Carrier) {
  return (
    Number(carrier.hasApiKey) + Number(carrier.hasSecretKey) + Number(carrier.hasWebhookSecret)
  );
}

interface CarrierTableProps {
  data: PaginatedResponse<Carrier> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: CarrierListParams;
  onFiltersChange: (updates: Partial<CarrierListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onCreateNew: () => void;
  onView: (carrier: Carrier) => void;
  onEdit: (carrier: Carrier) => void;
  onConfigure: (carrier: Carrier) => void;
}

export function CarrierTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  onCreateNew,
  onView,
  onEdit,
  onConfigure,
}: CarrierTableProps) {
  const columns = useMemo<ColumnDef<Carrier>[]>(
    () => [
      {
        id: 'name',
        header: 'Nhà vận chuyển',
        className: 'sticky left-0 z-[1] min-w-[150px] bg-white',
        headerClassName: 'sticky left-0 z-20 min-w-[150px] bg-gray-50',
        enableSorting: true,
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <CarrierAvatar name={row.original.name} logoUrl={row.original.logoUrl} />
            <div className="min-w-0">
              <p className="max-w-[156px] truncate text-sm font-semibold text-gray-900" title={row.original.name}>{row.original.name}</p>
              <p className="max-w-[156px] truncate font-mono text-xs text-gray-400" title={row.original.code}>{row.original.code}</p>
            </div>
          </div>
        ),
      },
      {
        id: 'providerType',
        header: 'Mã và loại',
        enableSorting: true,
        cell: ({ row }) => (
          <div className="space-y-1">
            <Badge variant="info">{formatEnumLabel(row.original.providerType)}</Badge>
            {row.original.baseUrl && (
              <p className="max-w-[132px] truncate text-xs text-gray-500" title={row.original.baseUrl}>
                {row.original.baseUrl}
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Danh mục',
        enableSorting: true,
        cell: ({ row }) => (
          <div className="space-y-1">
            <Badge className="whitespace-nowrap" variant={row.original.status === 'ACTIVE' ? 'success' : 'default'}>
              {row.original.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'}
            </Badge>
            <p className="text-xs text-gray-500">
              {row.original.status === 'ACTIVE' ? 'Có thể chọn' : 'Đã ẩn'}
            </p>
          </div>
        ),
      },
      {
        id: 'configEnabled',
        header: 'Cấu hình',
        cell: ({ row }) => (
          <div className="space-y-1 whitespace-nowrap">
            <Badge variant={row.original.configEnabled ? 'success' : 'default'}>
              {row.original.configEnabled == null ? 'Chưa thiết lập' : row.original.configEnabled ? 'Đã bật' : 'Đã tắt'}
            </Badge>
            <p className="text-xs text-gray-500">{countSavedSecrets(row.original)} / 3 khóa đã lưu</p>
          </div>
        ),
      },
      {
        id: 'connectionStatus',
        header: 'Kết quả kiểm tra',
        cell: ({ row }) => (
          <div className="space-y-1 whitespace-nowrap">
            <CarrierConnectionBadge
              status={row.original.connectionStatus}
              hasConfiguration={row.original.configEnabled != null}
            />
            {row.original.lastHealthCheckError && (
              <p className="max-w-[132px] whitespace-normal text-xs text-gray-500">
                Lần kiểm tra gần đây có lỗi
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'lastHealthCheckAt',
        header: 'Kiểm tra gần nhất',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-gray-500">
            {row.original.lastHealthCheckAt
              ? formatDateTime(row.original.lastHealthCheckAt)
              : 'Chưa kiểm tra'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        className: 'sticky right-0 z-[1] w-12 bg-white',
        headerClassName: 'sticky right-0 z-20 w-12 bg-gray-50',
        cell: ({ row }) => (
          <CarrierRowActions
            carrier={row.original}
            onView={onView}
            onEdit={onEdit}
            onConfigure={onConfigure}
          />
        ),
      },
    ],
    [onConfigure, onEdit, onView],
  );

  if (isLoading) {
    return <SkeletonTable rows={6} />;
  }

  if (isError) {
    return <ErrorCard onRetry={onRetry} />;
  }

  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined })}
        searchPlaceholder="Tìm theo tên, mã hoặc địa chỉ máy chủ API"
        filters={
          <>
            <Select
              options={PROVIDER_OPTIONS}
              value={filters.providerType ?? ''}
              onChange={(event) =>
                onFiltersChange({
                  providerType: (event.target.value as Carrier['providerType']) || undefined,
                })
              }
              aria-label="Loại đối tác"
              className="h-9 w-44 max-w-full text-sm"
            />
            <Select
              options={STATUS_OPTIONS}
              value={filters.status ?? ''}
              onChange={(event) =>
                onFiltersChange({ status: (event.target.value as Carrier['status']) || undefined })
              }
              aria-label="Trạng thái danh mục"
              className="h-9 w-48 max-w-full text-sm"
            />
            <Select
              options={CONFIG_OPTIONS}
              value={filters.enabled === undefined ? '' : String(filters.enabled)}
              onChange={(event) =>
                onFiltersChange({
                  enabled: event.target.value === '' ? undefined : event.target.value === 'true',
                })
              }
              aria-label="Trạng thái cấu hình"
              className="h-9 w-44 max-w-full text-sm"
            />
          </>
        }
        actions={
          <Button size="md" onClick={onCreateNew} leftIcon={<Plus className="h-4 w-4" />}>
            Thêm đối tác
          </Button>
        }
      />

      <DataTable
        className="[&_th]:px-2 [&_td]:px-2"
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        sort={sort}
        onSortChange={onSortChange}
        emptyState={
          <EmptyState
            icon={<Truck className="h-10 w-10" />}
            title="Không tìm thấy đối tác vận chuyển"
            message="Kiểm tra bộ lọc hoặc thêm đối tác mới."
            action={{ label: 'Thêm đối tác', onClick: onCreateNew }}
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
