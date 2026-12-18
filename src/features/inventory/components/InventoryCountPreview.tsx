import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Pagination } from '@/shared/components/table/Pagination';
import { useInventoryCountRows } from '../hooks/useInventoryCount';
import type { InventoryCountJob, InventoryCountSummary } from '../types/inventoryExcel.types';
import { isInventoryExcelForbidden } from '../utils/inventoryExcel';

function CountSummary({ summary }: { summary: InventoryCountSummary }) {
  const counts = [
    ['Tổng dòng', summary.rows],
    ['Hợp lệ', summary.rows - summary.errors],
    ['Tăng', summary.increases],
    ['Giảm', summary.decreases],
    ['Không đổi', summary.unchanged],
    ['Lỗi', summary.errors],
  ] as const;

  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {counts.map(([label, count]) => (
          <div key={label} className="rounded-md border border-gray-200 p-2">
            <dt className="text-xs text-gray-600">{label}</dt>
            <dd className="font-semibold tabular-nums">{count.toLocaleString('vi-VN')}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-gray-700">
        Dòng hợp lệ · Tồn thực tế {summary.beforeOnHand.toLocaleString('vi-VN')} →{' '}
        {summary.afterOnHand.toLocaleString('vi-VN')}
        {' · '}Đang giữ {summary.reserved.toLocaleString('vi-VN')}
        {' · '}Khả dụng {summary.beforeAvailable.toLocaleString('vi-VN')} →{' '}
        {summary.afterAvailable.toLocaleString('vi-VN')}
      </p>
    </div>
  );
}

const COLUMN_LABELS = [
  'Dòng XLSX',
  'Trạng thái',
  'Mã kho',
  'SKU',
  'Tồn trước',
  'Đang giữ',
  'Số kiểm đếm',
  'Chênh lệch',
  'Tồn sau',
  'Khả dụng sau',
  'Lý do',
  'Chi tiết lỗi',
];

const ERROR_LABELS: Record<string, string> = {
  BELOW_RESERVED: 'Thấp hơn lượng đang giữ',
  DUPLICATE_PAIR: 'Trùng SKU và kho',
  EXTRA_COLUMN: 'Dữ liệu nằm ngoài cột mẫu',
  ID_MISMATCH: 'Không khớp định danh',
  INVALID_COUNT: 'Phải là số nguyên không âm',
  INVALID_TEXT: 'Văn bản không hợp lệ',
  INVALID_UUID: 'Định danh không hợp lệ',
  INVALID_VERSION: 'Phiên bản tồn không hợp lệ',
  PAIR_NOT_FOUND: 'Không tìm thấy tồn kho cho SKU và kho này',
  REQUIRED: 'Thiếu dữ liệu bắt buộc',
  STALE_STOCK: 'Phiên bản tồn đã thay đổi',
  UNKNOWN_SKU: 'Không tìm thấy SKU',
  UNKNOWN_WAREHOUSE: 'Không tìm thấy kho',
  WAREHOUSE_OUT_OF_SCOPE: 'Kho ngoài phạm vi truy cập',
};

const FIELD_LABELS: Record<string, string> = {
  row: 'Dòng kiểm kê',
  warehouse_code: 'Mã kho',
  warehouse_name: 'Tên kho',
  sku: 'SKU',
  inventory_id: 'ID tồn kho',
  variant_id: 'ID biến thể',
  warehouse_id: 'ID kho',
  on_hand: 'Tồn thực tế',
  reserved: 'Đang giữ',
  available: 'Khả dụng',
  stock_version: 'Phiên bản tồn kho',
  counted_on_hand: 'Số kiểm đếm',
  reason: 'Lý do',
};

function rowResult(status: InventoryCountJob['status'], delta: number | undefined, hasErrors: boolean) {
  if (hasErrors) return 'Lỗi';
  if (delta === 0) return 'Không đổi';
  if (status === 'CONFLICT') return 'Chưa áp dụng';
  if (delta == null) return 'Chưa có dữ liệu';
  return status === 'COMMITTED' ? 'Đã áp dụng' : 'Hợp lệ';
}

export function InventoryCountPreview({
  actor,
  job,
  onForbidden,
  actions,
}: {
  actor: string | null;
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

  if (forbidden) return <p role="alert">Bạn không còn quyền xem trước lô này.</p>;
  const data = rows.data;

  return (
    <div className="space-y-3">
      {job.summary && <CountSummary summary={job.summary} />}
      {rows.isPending && (
        <p role="status" className="text-sm">
          Đang tải các dòng xem trước…
        </p>
      )}
      {rows.isError && (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm text-danger-700">
            Không thể tải các dòng xem trước.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void rows.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {data && rows.isSuccess && (
        <>
          <p className="text-xs text-gray-600">Cuộn ngang bảng để xem tất cả cột.</p>
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng kiểm kê có thể cuộn ngang"
            className="max-w-full overflow-x-auto rounded-lg border border-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
          >
            <table className="w-full divide-y divide-gray-200 text-sm">
              <caption className="sr-only">{job.status === 'COMMITTED' ? 'Kết quả từng dòng kiểm kê' : 'Các dòng xem trước kiểm kê'}</caption>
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
                    <td className={`whitespace-nowrap px-3 py-2 font-medium${errors.length ? ' text-danger-700' : ''}`}>
                      {rowResult(job.status, delta, !!errors.length)}
                    </td>
                    <td className="px-3 py-2">{source.warehouseCode ?? '—'}</td>
                    <td className="px-3 py-2 font-mono">{source.sku ?? '—'}</td>
                    <td className="px-3 py-2">{before?.onHand ?? '—'}</td>
                    <td className="px-3 py-2">{before?.reserved ?? '—'}</td>
                    <td className="px-3 py-2">{source.countedOnHand ?? '—'}</td>
                    <td className="px-3 py-2">
                      {delta != null && delta > 0 ? `+${delta}` : (delta ?? '—')}
                    </td>
                    <td className="px-3 py-2">{after?.onHand ?? '—'}</td>
                    <td className="px-3 py-2">{after?.available ?? '—'}</td>
                    <td className="max-w-48 break-words px-3 py-2">{source.reason || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {errors.map(({ column, code }, index) => (
                        <p key={`${column}-${code}-${index}`} className="text-danger-700">
                          <span title={column}>{Object.prototype.hasOwnProperty.call(FIELD_LABELS, column) ? FIELD_LABELS[column] : column}</span>
                          {' · '}
                          {Object.prototype.hasOwnProperty.call(ERROR_LABELS, code) ? ERROR_LABELS[code] : `Lỗi chưa phân loại (${code})`}
                        </p>
                      ))}
                      {!errors.length && <span aria-hidden="true">—</span>}
                    </td>
                  </tr>
                ))}
                {!data.items.length && (
                  <tr>
                    <td colSpan={COLUMN_LABELS.length} className="p-4 text-center">
                      Không có dòng kiểm kê trên trang này.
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
      {actions(rows.isSuccess && !rows.isFetching && rows.data.items.length > 0)}
    </div>
  );
}
