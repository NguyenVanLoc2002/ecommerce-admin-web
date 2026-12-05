import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Pagination } from '@/shared/components/table/Pagination';
import { useInventoryCountRows } from '../hooks/useInventoryCount';
import type { InventoryCountJob, InventoryCountSummary } from '../types/inventoryExcel.types';
import { isInventoryExcelForbidden } from '../utils/inventoryExcel';

function CountSummary({ summary }: { summary: InventoryCountSummary }) {
  const counts = [
    ['Rows', summary.rows],
    ['Increases', summary.increases],
    ['Decreases', summary.decreases],
    ['Unchanged', summary.unchanged],
    ['Errors', summary.errors],
  ] as const;

  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {counts.map(([label, count]) => (
          <div key={label} className="rounded-md border border-gray-200 p-2">
            <dt className="text-xs text-gray-600">{label}</dt>
            <dd className="font-semibold tabular-nums">{count.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-gray-700">
        Valid rows · On hand {summary.beforeOnHand.toLocaleString()} →{' '}
        {summary.afterOnHand.toLocaleString()}
        {' · '}Reserved {summary.reserved.toLocaleString()}
        {' · '}Available {summary.beforeAvailable.toLocaleString()} →{' '}
        {summary.afterAvailable.toLocaleString()}
      </p>
    </div>
  );
}

const COLUMN_LABELS = [
  'Excel row',
  'Warehouse',
  'SKU',
  'Count',
  'On hand',
  'Reserved',
  'Available',
  'Delta',
  'Reason',
  'Errors',
];

export function InventoryCountPreview({
  actor,
  job,
  onForbidden,
  actions,
}: {
  actor: string | number | null | undefined;
  job: InventoryCountJob;
  onForbidden: () => void;
  actions: (canReview: boolean) => ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(50);
  const rows = useInventoryCountRows(actor, job, page, size);
  const forbidden = isInventoryExcelForbidden(rows.error);
  useEffect(() => {
    if (forbidden) onForbidden();
  }, [forbidden, onForbidden]);

  if (forbidden) return <p role="alert">You no longer have permission to view this preview.</p>;
  const data = rows.data;

  return (
    <div className="space-y-3">
      {job.summary && <CountSummary summary={job.summary} />}
      {rows.isPending && (
        <p role="status" className="text-sm">
          Loading preview rows…
        </p>
      )}
      {rows.isError && (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm text-danger-700">
            Could not load preview rows.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void rows.refetch()}>
            Retry preview rows
          </Button>
        </div>
      )}
      {data && rows.isSuccess && (
        <>
          <div className="max-w-full overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full divide-y divide-gray-200 text-sm">
              <caption className="sr-only">Inventory count preview rows</caption>
              <thead className="bg-gray-50">
                <tr>
                  {COLUMN_LABELS.map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 text-left font-medium"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.items.map(({ source, before, after, delta, errors }) => (
                  <tr key={source.row} className="align-top">
                    <td className="px-3 py-2">{source.row}</td>
                    <td className="px-3 py-2">{source.warehouseCode ?? '—'}</td>
                    <td className="px-3 py-2 font-mono">{source.sku ?? '—'}</td>
                    <td className="px-3 py-2">{source.countedOnHand ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {before?.onHand ?? '—'} → {after?.onHand ?? '—'}
                    </td>
                    <td className="px-3 py-2">{before?.reserved ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {before?.available ?? '—'} → {after?.available ?? '—'}
                    </td>
                    <td className="px-3 py-2">
                      {delta != null && delta > 0 ? `+${delta}` : (delta ?? '—')}
                    </td>
                    <td className="max-w-48 break-words px-3 py-2">{source.reason || '—'}</td>
                    <td className="px-3 py-2 text-danger-700">
                      {errors.map(({ column, code }, index) => (
                        <p key={`${column}-${code}-${index}`}>
                          <span className="font-mono">{column}</span>
                          {' · '}
                          {code}
                        </p>
                      ))}
                      {!errors.length && <span className="text-gray-400">—</span>}
                    </td>
                  </tr>
                ))}
                {!data.items.length && (
                  <tr>
                    <td colSpan={COLUMN_LABELS.length} className="p-4 text-center">
                      No preview rows on this page.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={data}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPage(0);
              setSize(nextSize);
            }}
          />
        </>
      )}
      {actions(rows.isSuccess && rows.data.items.length > 0)}
    </div>
  );
}
