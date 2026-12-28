import { type FormEvent, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { History, ListFilter } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { redemptionStatuses } from '@/features/loyalty/types/loyalty.types';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import type { ColumnDef } from '@/shared/components/table/types';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Select } from '@/shared/components/ui/Select';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { AppError } from '@/shared/types/api.types';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import {
  firstMembershipPage,
  useMembershipHistory,
  useMembershipRedemption,
} from '../hooks/useCustomerMembership';
import {
  ledgerTypeLabels,
  membershipTierLabels,
  type MembershipLedgerEntry,
} from '../types/membership.types';
import { formatDelta, formatMembershipTime, formatPoints } from './membershipFormatting';

const REDEMPTION_PARAM = 'ledger.redemption';
const ID_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const FILTER_OPTIONS = { namespace: 'ledger', preserveLocationState: true };
const DEFAULT_FILTERS = { ...firstMembershipPage, type: '', from: '', to: '', documentRef: '' };
const LEDGER_TYPES = Object.keys(ledgerTypeLabels) as (keyof typeof ledgerTypeLabels)[];
const TYPE_OPTIONS = [
  { value: '', label: 'Tất cả loại' },
  ...LEDGER_TYPES.map((value) => ({ value, label: ledgerTypeLabels[value] })),
];
const LINK_CLASS =
  'text-primary-700 underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-primary-500';

function localMidnight(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const instant = Date.parse(`${date}T00:00:00+07:00`);
  const midnight = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(instant) && midnight.toISOString().slice(0, 10) === date
    ? instant
    : undefined;
}

function RedemptionLink({ id, label }: { id: string; label: string }) {
  const state: unknown = useLocation().state;
  const [searchParams] = useSearchParams();
  const params = new URLSearchParams(searchParams);
  params.set(REDEMPTION_PARAM, id);

  return (
    <Link to={{ search: params.toString() }} replace state={state} className={LINK_CLASS}>
      {label}
    </Link>
  );
}

const ledgerColumns = (canReadOrders: boolean): ColumnDef<MembershipLedgerEntry>[] => [
  {
    id: 'occurredAt',
    header: 'Thời điểm (ICT)',
    cell: ({ row: { original } }) => (
      <time className="whitespace-nowrap" dateTime={original.occurredAt}>
        {formatMembershipTime(original.occurredAt)}
      </time>
    ),
  },
  {
    id: 'type',
    header: 'Loại giao dịch',
    cell: ({ row: { original } }) => {
      const type = LEDGER_TYPES.find((value) => value === original.type);
      return (
        <div className="min-w-28 max-w-52">
          <p className="font-medium">{type ? ledgerTypeLabels[type] : formatEnumLabel(original.type)}</p>
          <p className="break-words text-xs text-gray-600">{original.sourceRef}</p>
          <p className="break-words text-xs text-gray-600">Phiên bản {original.policyVersion}</p>
          {original.tierBefore &&
            original.tierAfter &&
            original.tierBefore !== original.tierAfter && (
              <p className="mt-1 text-xs text-gray-600">
                {membershipTierLabels[original.tierBefore]} →{' '}
                {membershipTierLabels[original.tierAfter]}
              </p>
            )}
        </div>
      );
    },
  },
  {
    id: 'deltas',
    header: 'Thay đổi điểm',
    cell: ({ row: { original } }) => (
      <div className="whitespace-nowrap tabular-nums">
        <div>Khả dụng {formatDelta(original.availableDelta)}</div>
        <div>Xét hạng {formatDelta(original.qualifyingDelta)}</div>
        {original.recoveryDelta !== 0 && <div>Khôi phục {formatDelta(original.recoveryDelta)}</div>}
      </div>
    ),
  },
  {
    id: 'balances',
    header: 'Điểm khả dụng trước → sau',
    cell: ({ row: { original } }) => (
      <div className="whitespace-nowrap tabular-nums">
        <div>
          Trước{' '}
          {original.availableBefore == null
            ? 'Chưa có dữ liệu'
            : formatPoints(original.availableBefore)}
        </div>
        <div>
          Sau{' '}
          {original.availableAfter == null ? 'Chưa có dữ liệu' : formatPoints(original.availableAfter)}
        </div>
      </div>
    ),
  },
  {
    id: 'reference',
    header: 'Chứng từ / nguồn',
    cell: ({ row: { original } }) => (
      <div className="min-w-32 space-y-1 break-words">
        {original.documentRef && <div>{original.documentRef}</div>}
        {original.documentType && (
          <p className="text-xs text-gray-600" title={original.documentType ?? undefined}>{formatEnumLabel(original.documentType, 'Loại chứng từ chưa xác định')}</p>
        )}
        {original.orderId && canReadOrders && (
          <Link to={routes.orders.detail(original.orderId)} className={LINK_CLASS}>
            Xem đơn
          </Link>
        )}
        {original.redemptionId && (
          <RedemptionLink id={original.redemptionId} label="Xem lượt đổi" />
        )}
        {!original.documentRef && !original.orderId && !original.redemptionId && (
          <span className="text-gray-500">Chưa có dữ liệu</span>
        )}
      </div>
    ),
  },
  {
    id: 'audit',
    header: 'Người ghi / lý do',
    cell: ({ row: { original } }) => (
      <div className="min-w-36 max-w-64 break-words">
        {original.reason && <p>{original.reason}</p>}
        <p className="text-xs text-gray-600">{original.actor ?? 'Không rõ người ghi'}</p>
      </div>
    ),
  },
];

export function MembershipHistory({ customerId, canReadOrders }: { customerId: string; canReadOrders: boolean }) {
  const columns = useMemo(() => ledgerColumns(canReadOrders), [canReadOrders]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters, resetFilters] = useTableFilters(DEFAULT_FILTERS, FILTER_OPTIONS);
  const state: unknown = useLocation().state;
  const [searchParams, setSearchParams] = useSearchParams();
  const redemptionId = searchParams.get(REDEMPTION_PARAM);
  const type = LEDGER_TYPES.find((value) => value === filters.type);
  const from = localMidnight(filters.from);
  const to = localMidnight(filters.to);
  const invalidRange =
    (!!filters.from && from === undefined) ||
    (!!filters.to && to === undefined) ||
    (from !== undefined && to !== undefined && from > to);
  const page =
    Number.isInteger(filters.page) && filters.page >= 0 && filters.page <= 2_147_483_647
      ? filters.page
      : 0;
  const size = [10, 20, 50, 100].includes(filters.size) ? filters.size : DEFAULT_FILTERS.size;
  const filtered = Boolean(type || filters.from || filters.to || filters.documentRef);
  const { data, error, isError, isLoading, refetch } = useMembershipHistory(
    customerId,
    {
      page,
      size,
      type,
      from: from === undefined ? undefined : new Date(from).toISOString(),
      // The form includes the whole end date. The API excludes the following midnight.
      to: to === undefined ? undefined : new Date(to + 86_400_000).toISOString(),
      documentRef: filters.documentRef || undefined,
    },
    !invalidRange,
  );
  const status = isAxiosError(error) ? error.response?.status : undefined;
  const code = error instanceof AppError ? error.code : undefined;
  const forbidden = code === 'FORBIDDEN' || status === 403;
  const unavailable = code === 'NOT_FOUND' || code === 'CUSTOMER_NOT_FOUND' || status === 404;
  const linkedRedemption = redemptionId && ID_PATTERN.test(redemptionId) && data?.items.some((entry) => entry.redemptionId === redemptionId);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ref = new FormData(event.currentTarget).get('documentRef');
    setFilters({ documentRef: typeof ref === 'string' ? ref.trim() : '' });
  }

  function closeRedemption() {
    const params = new URLSearchParams(searchParams);
    params.delete(REDEMPTION_PARAM);
    setSearchParams(params, { replace: true, state });
  }

  return (
    <section aria-labelledby="ledger-heading" className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-4 shadow-sm sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <h2 id="ledger-heading" className="text-base font-semibold">Sổ điểm thành viên</h2>
        {!forbidden && !unavailable && (
          <Button variant="secondary" onClick={() => setFiltersOpen(true)} leftIcon={<ListFilter className="h-4 w-4" />}>
            Lọc sổ điểm{filtered ? ' · Đang lọc' : ''}
          </Button>
        )}
      </div>
      {filtersOpen && !forbidden && !unavailable && (
        <Drawer open onClose={() => setFiltersOpen(false)} title="Lọc sổ điểm" footer={
          <>
            <Button type="button" variant="secondary" onClick={resetFilters}
              disabled={!filtered && page === 0 && size === DEFAULT_FILTERS.size}>
              Xóa bộ lọc
            </Button>
            <Button type="button" onClick={() => setFiltersOpen(false)}>Xem kết quả</Button>
          </>
        }>
          <div className="grid gap-4">
            <label className="grid gap-1 text-sm font-medium">
              Loại giao dịch
              <Select options={TYPE_OPTIONS} value={type ?? ''} onChange={(event) => setFilters({ type: event.target.value })} />
            </label>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1 text-sm font-medium">
                Từ ngày (ICT)
                <Input type="date" value={filters.from} onChange={(event) => setFilters({ from: event.target.value })} />
              </label>
              <label className="grid min-w-0 gap-1 text-sm font-medium">
                Đến ngày (ICT)
                <Input type="date" value={filters.to} onChange={(event) => setFilters({ to: event.target.value })} />
              </label>
            </div>
            <form onSubmit={search} className="flex items-end gap-2" key={filters.documentRef}>
              <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
                Mã chứng từ
                <Input name="documentRef" type="search" defaultValue={filters.documentRef} />
              </label>
              <Button type="submit" variant="secondary">Tìm</Button>
            </form>
            {invalidRange && <p role="alert" className="text-sm text-danger-700">Chọn ngày kết thúc không trước ngày bắt đầu.</p>}
          </div>
        </Drawer>
      )}
      {invalidRange ? (
        <p role="alert" className="text-sm text-danger-700">
          Chọn ngày kết thúc không trước ngày bắt đầu.
        </p>
      ) : isLoading ? (
        <div role="status" aria-label="Đang tải sổ điểm">
          <SkeletonTable rows={4} />
        </div>
      ) : isError ? (
        <div role="alert">
          <ErrorCard
            message={
              forbidden
                ? 'Bạn không có quyền xem sổ điểm.'
                : unavailable
                  ? 'Sổ điểm chưa khả dụng.'
                  : 'Không tải được sổ điểm.'
            }
            onRetry={forbidden || unavailable ? undefined : () => void refetch()}
          />
        </div>
      ) : data && page > 0 && page >= data.totalPages ? (
        <div className="space-y-2 py-4">
          <p className="text-sm text-gray-600">Trang sổ điểm này không còn khả dụng.</p>
          <Button
            variant="secondary"
            onClick={() => setFilters({ page: Math.max(0, data.totalPages - 1) })}
          >
            Về trang có dữ liệu
          </Button>
        </div>
      ) : data ? (
        <>
          <DataTable
            columns={columns}
            data={data.items}
            getRowId={(entry) => String(entry.id)}
            emptyState={
              <EmptyState
                icon={<History className="h-10 w-10" />}
                title={filtered ? 'Không có giao dịch phù hợp' : 'Chưa có giao dịch điểm'}
                message={
                  filtered
                    ? 'Thử đổi mã chứng từ, loại giao dịch hoặc khoảng ngày.'
                    : 'Các giao dịch điểm sẽ hiển thị ở đây.'
                }
              />
            }
          />
          {data.totalItems > 0 && (
            <Pagination
              pagination={data}
              onPageChange={(page) => setFilters({ page })}
              onPageSizeChange={(size) => setFilters({ page: 0, size })}
            />
          )}
        </>
      ) : null}
      {redemptionId && linkedRedemption && !isError && !invalidRange && (
        <RedemptionDetails
          customerId={customerId}
          redemptionId={redemptionId}
          onClose={closeRedemption}
        />
      )}
    </section>
  );
}

function RedemptionDetails({
  customerId,
  redemptionId,
  onClose,
}: {
  customerId: string;
  redemptionId: string;
  onClose: () => void;
}) {
  const { data, error, isError, isLoading, refetch } = useMembershipRedemption(customerId, redemptionId);
  const unavailable = error instanceof AppError && ['FORBIDDEN', 'NOT_FOUND'].includes(error.code);
  const redemption = data?.customerId === customerId && data.redemptionId === redemptionId ? data : undefined;

  return (
    <Drawer open onClose={onClose} title="Chi tiết lượt đổi" footer={<Button variant="secondary" onClick={onClose}>Quay lại</Button>}>
      {isLoading ? (
        <div role="status">Đang tải lượt đổi…</div>
      ) : isError || !redemption ? (
        <div role="alert">
          <ErrorCard
            message="Không xem được chi tiết lượt đổi."
            onRetry={isError && !unavailable ? () => void refetch() : undefined}
          />
        </div>
      ) : (
        <dl className="grid grid-cols-2 gap-3 break-words text-sm">
          <dt>Mã lượt đổi</dt>
          <dd className="break-all">{redemption.redemptionId}</dd>
          <dt>Quà</dt>
          <dd>{redemption.rewardName}</dd>
          <dt>Trạng thái</dt>
          <dd>{redemptionStatuses[redemption.status] ?? formatEnumLabel(redemption.status)}</dd>
          <dt>Điểm đã dùng</dt>
          <dd>{formatPoints(redemption.points)}</dd>
          <dt>Tiếp nhận (ICT)</dt>
          <dd>{formatMembershipTime(redemption.acceptedAt)}</dd>
          <dt>Hẹn bàn giao</dt>
          <dd>{redemption.targetAt ? formatMembershipTime(redemption.targetAt) : 'Chưa có dữ liệu'}</dd>
          <dt>Khách nhận quà</dt>
          <dd>{redemption.receivedAt ? formatMembershipTime(redemption.receivedAt) : 'Chưa có dữ liệu'}</dd>
          <dt className="sr-only">Mở lượt đổi quà</dt>
          <dd className="col-span-2"><Link to={routes.loyalty.redemptionDetail(redemptionId)} className={LINK_CLASS}>Mở chi tiết lượt đổi quà</Link></dd>
        </dl>
      )}
    </Drawer>
  );
}
