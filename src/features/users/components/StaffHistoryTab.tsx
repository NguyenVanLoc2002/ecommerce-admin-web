import { auditLabel } from '@/features/audit-log/auditLabels';
import { useState } from 'react';
import { AuditLogChangesCell, useAuditLogs, type AuditLogDetails } from '@/features/audit-log';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Pagination } from '@/shared/components/table/Pagination';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';

function toRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function parseAuditDetails(details: AuditLogDetails): AuditLogDetails {
  if (typeof details !== 'string') return details;
  try {
    return toRecord(JSON.parse(details)) ?? details;
  } catch {
    return details;
  }
}

export function StaffHistoryTab({ userId }: { userId: string }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const history = useAuditLogs(
    { entityType: 'USER', entityId: userId, page, size, sort: 'createdAt,desc' },
    0,
  );

  if (history.isError) {
    const forbidden = history.error instanceof AppError && history.error.code === 'FORBIDDEN';
    return (
      <ErrorCard
        message={
          forbidden
            ? 'You do not have permission to view staff history.'
            : 'Unable to load staff history.'
        }
        onRetry={() => void history.refetch()}
      />
    );
  }
  if (history.isPending || (history.isFetching && !history.isFetchedAfterMount)) {
    return <p role="status">Loading staff history…</p>;
  }
  if (!history.data.items.length)
    return <p className="text-sm text-gray-600">No changes recorded for this account.</p>;

  return (
    <section
      className="overflow-hidden rounded-lg border border-gray-200 bg-white"
      aria-label="Staff account history"
    >
      <ol className="divide-y divide-gray-100">
        {history.data.items.map((entry) => {
          const details = parseAuditDetails(entry.details);
          const record = toRecord(details);
          const scope = toRecord(record?.scope);
          const revoked = Array.isArray(record?.revokedOverrides) ? record.revokedOverrides : [];
          const revokedCodes = revoked.flatMap((item: unknown) => {
            const code = toRecord(item)?.code;
            return typeof code === 'string' ? [code] : [];
          });

          return (
            <li key={entry.id} className="space-y-2 px-4 py-3 text-sm text-gray-700">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold text-gray-900">{auditLabel(entry.action)}</h2>
                <time dateTime={entry.createdAt} className="text-xs text-gray-500">
                  {formatDateTime(entry.createdAt)}
                </time>
              </div>
              <p className="break-words text-xs text-gray-500">
                By {entry.actor || 'Unknown actor'}
              </p>
              {typeof record?.code === 'string' && (
                <p className="break-all font-medium">{record.code}</p>
              )}
              {typeof scope?.type === 'string' && (
                <p className="break-words text-xs text-gray-500">
                  Scope: {formatEnumLabel(scope.type)}
                  {typeof scope.key === 'string' && scope.key && ` (${scope.key})`}
                </p>
              )}
              {typeof record?.reason === 'string' && (
                <p className="whitespace-pre-wrap break-words">Lý do — {record.reason}</p>
              )}
              {revokedCodes.length > 0 && (
                <p className="break-words">Revoked overrides: {revokedCodes.join(', ')}</p>
              )}
              <AuditLogChangesCell details={details} />
            </li>
          );
        })}
      </ol>
      <Pagination
        pagination={history.data}
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPage(0);
          setSize(value);
        }}
      />
    </section>
  );
}
