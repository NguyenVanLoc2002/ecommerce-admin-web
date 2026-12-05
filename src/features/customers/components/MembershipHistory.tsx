import { type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { History } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import type { ColumnDef } from '@/shared/components/table/types';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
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
  { value: '', label: 'All types' },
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

const COLUMNS: ColumnDef<MembershipLedgerEntry>[] = [
  {
    id: 'occurredAt',
    header: 'When (ICT)',
    cell: ({ row: { original } }) => (
      <time className="whitespace-nowrap" dateTime={original.occurredAt}>
        {formatMembershipTime(original.occurredAt)}
      </time>
    ),
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ row: { original } }) => {
      const type = LEDGER_TYPES.find((value) => value === original.type);
      return (
        <div className="min-w-28">
          {type ? ledgerTypeLabels[type] : formatEnumLabel(original.type)}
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
    header: 'Points change',
    cell: ({ row: { original } }) => (
      <div className="whitespace-nowrap tabular-nums">
        <div>Available {formatDelta(original.availableDelta)}</div>
        <div>Qualifying {formatDelta(original.qualifyingDelta)}</div>
        {original.recoveryDelta !== 0 && <div>Recovery {formatDelta(original.recoveryDelta)}</div>}
      </div>
    ),
  },
  {
    id: 'balances',
    header: 'Available balance',
    cell: ({ row: { original } }) => (
      <div className="whitespace-nowrap tabular-nums">
        <div>
          Before{' '}
          {original.availableBefore == null
            ? 'Unavailable'
            : formatPoints(original.availableBefore)}
        </div>
        <div>
          After{' '}
          {original.availableAfter == null ? 'Unavailable' : formatPoints(original.availableAfter)}
        </div>
      </div>
    ),
  },
  {
    id: 'reference',
    header: 'Reference',
    cell: ({ row: { original } }) => (
      <div className="min-w-32 space-y-1 break-words">
        {original.documentRef && <div>{original.documentRef}</div>}
        {original.documentType && (
          <p className="text-xs text-gray-600">{formatEnumLabel(original.documentType)}</p>
        )}
        {original.type === 'MANUAL_ADJUSTMENT' && (
          <p className="text-xs text-gray-600">Request {original.sourceRef}</p>
        )}
        {original.orderId && (
          <Link to={routes.orders.detail(original.orderId)} className={LINK_CLASS}>
            View order
          </Link>
        )}
        {original.redemptionId && (
          <RedemptionLink id={original.redemptionId} label="View redemption" />
        )}
        {!original.documentRef && !original.orderId && !original.redemptionId && (
          <span className="text-gray-500">Unavailable</span>
        )}
      </div>
    ),
  },
  {
    id: 'audit',
    header: 'Audit',
    cell: ({ row: { original } }) => (
      <div className="min-w-36 max-w-64 break-words">
        {original.reason && <p>{original.reason}</p>}
        <p className="text-xs text-gray-600">{original.actor ?? 'Actor unavailable'}</p>
      </div>
    ),
  },
];

export function MembershipHistory({ customerId }: { customerId: string }) {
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
  const unavailable = code === 'NOT_FOUND' || status === 404;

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
    <section aria-labelledby="ledger-heading" className="space-y-4 rounded-lg border bg-white p-5">
      <h2 id="ledger-heading" className="text-base font-semibold">
        Points history
      </h2>
      {!forbidden && !unavailable && (
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="grid gap-1 text-sm font-medium">
            Transaction type
            <Select
              options={TYPE_OPTIONS}
              value={type ?? ''}
              onChange={(event) => setFilters({ type: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            From (ICT)
            <Input
              type="date"
              value={filters.from}
              onChange={(event) => setFilters({ from: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Through (ICT)
            <Input
              type="date"
              value={filters.to}
              onChange={(event) => setFilters({ to: event.target.value })}
            />
          </label>
          <form onSubmit={search} className="flex items-end gap-2" key={filters.documentRef}>
            <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
              Document code
              <Input name="documentRef" type="search" defaultValue={filters.documentRef} />
            </label>
            <Button type="submit" variant="secondary">
              Find
            </Button>
          </form>
          <Button
            type="button"
            variant="secondary"
            onClick={resetFilters}
            disabled={!filtered && page === 0 && size === DEFAULT_FILTERS.size}
          >
            Reset filters
          </Button>
        </div>
      )}
      {invalidRange ? (
        <p role="alert" className="text-sm text-danger-700">
          Select valid dates with the end date on or after the start date.
        </p>
      ) : isLoading ? (
        <div role="status" aria-label="Loading points history">
          <SkeletonTable rows={4} />
        </div>
      ) : isError ? (
        <div role="alert">
          <ErrorCard
            message={
              forbidden
                ? 'You do not have permission to view points history.'
                : unavailable
                  ? 'Points history is unavailable on this server.'
                  : 'Could not load points history.'
            }
            onRetry={forbidden || unavailable ? undefined : () => void refetch()}
          />
        </div>
      ) : data && page > 0 && page >= data.totalPages ? (
        <div className="space-y-2 py-4">
          <p className="text-sm text-gray-600">This history page is no longer available.</p>
          <Button
            variant="secondary"
            onClick={() => setFilters({ page: Math.max(0, data.totalPages - 1) })}
          >
            Go to available history
          </Button>
        </div>
      ) : data ? (
        <>
          <DataTable
            columns={COLUMNS}
            data={data.items}
            getRowId={(entry) => String(entry.id)}
            emptyState={
              <EmptyState
                icon={<History className="h-10 w-10" />}
                title={filtered ? 'No matching transactions' : 'No points history yet'}
                message={
                  filtered
                    ? 'Change the document code, type, or dates.'
                    : 'Points transactions will appear here.'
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
      {redemptionId && ID_PATTERN.test(redemptionId) && data && !isError && !invalidRange && (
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
  const { data, isError, isLoading, refetch } = useMembershipRedemption(customerId, redemptionId);
  const redemption = data?.customerId === customerId ? data : undefined;

  return (
    <Modal open onClose={onClose} title="Redemption details">
      {isLoading ? (
        <div role="status">Loading redemption details…</div>
      ) : isError || !redemption ? (
        <div role="alert">
          <ErrorCard
            message="Redemption details are unavailable."
            onRetry={isError ? () => void refetch() : undefined}
          />
        </div>
      ) : (
        <dl className="grid grid-cols-2 gap-3 break-words text-sm">
          <dt>Redemption ID</dt>
          <dd>{redemption.redemptionId}</dd>
          <dt>Reward</dt>
          <dd>{redemption.rewardName}</dd>
          <dt>Status</dt>
          <dd>{formatEnumLabel(redemption.status)}</dd>
          <dt>Points spent</dt>
          <dd>{formatPoints(redemption.points)}</dd>
          <dt>Accepted (ICT)</dt>
          <dd>{formatMembershipTime(redemption.acceptedAt)}</dd>
        </dl>
      )}
    </Modal>
  );
}
