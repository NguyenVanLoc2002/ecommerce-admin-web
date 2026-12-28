import { auditLabel } from '@/features/audit-log/auditLabels';
import { useState } from 'react';
import { AuditLogChangesCell, useAuditLogs, type AuditLogDetails } from '@/features/audit-log';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Pagination } from '@/shared/components/table/Pagination';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { StaffPermissionName } from './StaffPermissionName';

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
            ? 'Bạn không có quyền xem lịch sử nhân viên.'
            : 'Không tải được lịch sử nhân viên.'
        }
        onRetry={() => void history.refetch()}
      />
    );
  }
  if (history.isPending || (history.isFetching && !history.isFetchedAfterMount)) {
    return <p role="status">Đang tải lịch sử…</p>;
  }
  if (!history.data.items.length)
    return <p className="text-sm text-gray-600">Chưa có thay đổi nào cho tài khoản này.</p>;

  return (
    <section
      className="overflow-hidden rounded-lg border border-gray-200 bg-white"
      aria-label="Lịch sử tài khoản nhân viên"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] table-fixed text-left text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Thời gian', 'Thao tác', 'Người thực hiện', 'Chi tiết'].map((t) => (
                <th className="p-3" scope="col" key={t}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {history.data.items.map((entry) => {
              const details = parseAuditDetails(entry.details);
              const record = toRecord(details);
              const scope = toRecord(record?.scope);
              const revoked = Array.isArray(record?.revokedOverrides)
                ? record.revokedOverrides
                : [];
              const revokedCodes = revoked.flatMap((item: unknown) => {
                const code = toRecord(item)?.code;
                return typeof code === 'string' ? [code] : [];
              });

              return (
                <tr key={entry.id} className="align-top [overflow-wrap:anywhere] [&>td]:p-3">
                  <td>
                    <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
                  </td>
                  <td>{auditLabel(entry.action)}</td>
                  <td>{entry.actor || '—'}</td>
                  <td className="space-y-2">
                    {typeof record?.code === 'string' && (
                      <StaffPermissionName code={record.code} />
                    )}
                    {typeof scope?.type === 'string' && (
                      <p className="break-words text-xs text-gray-500">
                        Phạm vi: {formatEnumLabel(scope.type)}
                        {typeof scope.key === 'string' && scope.key && ` (${scope.key})`}
                      </p>
                    )}
                    {typeof record?.reason === 'string' && (
                      <p className="whitespace-pre-wrap break-words">Lý do — {record.reason}</p>
                    )}
                    {revokedCodes.length > 0 && (
                      <div>
                        <p>Thiết lập riêng đã thu hồi</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4">
                          {revokedCodes.map((code) => (
                            <li key={code}><StaffPermissionName code={code} /></li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <AuditLogChangesCell details={details} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
