import { useState } from 'react';
import { EmptyState } from '@/shared/components/feedback';
import { DataTable, Pagination, type ColumnDef } from '@/shared/components/table';
import { Select } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/utils/formatDate';
import { useRedemptionLedger } from '../hooks/useLoyalty';
import { pointText } from '../lib/loyaltyModel';
import type { LedgerRow, Redemption } from '../types/loyalty.types';
import { LoyaltyReadState } from './LoyaltyReadState';

export function RedemptionLedger({ redemption }: { redemption: Redemption }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [filter, setFilter] = useState('');
  const docs = [...new Set(redemption.events.flatMap(({ documentRef }) => documentRef ? [documentRef] : []))];
  const query = useRedemptionLedger(redemption.customerId, { page, size, documentRef: filter || undefined });
  const rows = query.data?.items.filter((entry) => entry.redemptionId === redemption.redemptionId) ?? [];
  const columns: ColumnDef<LedgerRow>[] = [
    { id: 'date', header: 'Thời điểm', cell: ({ row: { original } }) => <span className="whitespace-nowrap">{formatDateTime(original.occurredAt)}</span> },
    { id: 'type', header: 'Bút toán / chứng từ', cell: ({ row: { original } }) => <div className="max-w-48 whitespace-normal break-words"><p>{ledgerType(original.type)}</p><p className="text-xs text-muted">{original.documentRef ?? 'Chưa có chứng từ'}</p>{original.originalDebitId != null && <p className="text-xs text-muted">Bút toán gốc: {original.originalDebitId}</p>}</div> },
    { id: 'before', header: 'Khả dụng trước', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{pointText(original.availableBefore)}</span> },
    { id: 'delta', header: 'Chênh lệch', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{original.availableDelta > 0 ? '+' : ''}{pointText(original.availableDelta)}</span> },
    { id: 'after', header: 'Khả dụng sau', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{pointText(original.availableAfter)}</span> },
    { id: 'version', header: 'Phiên bản chính sách', cell: ({ row: { original } }) => <span className="whitespace-nowrap text-xs">{original.policyVersion ?? 'Chưa có dữ liệu'}</span> },
  ];
  return <section className="min-w-0 space-y-3" aria-label="Sổ điểm liên kết">
    <p className="text-sm text-muted">Chỉ hiển thị bút toán có mã lượt đổi khớp. Máy chủ phân trang theo sổ điểm của khách; một trang có thể không có bút toán khớp.</p>
    {query.isError || !query.data ? (
      <LoyaltyReadState error={query.error} retry={() => void query.refetch()} />
    ) : <>
      {docs.length > 0 && <div className="max-w-80 space-y-1">
        <label htmlFor="loyalty-ledger-document" className="text-sm font-medium">Chứng từ</label>
        <Select id="loyalty-ledger-document" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0); }}
          options={[{ value: '', label: 'Tất cả' }, ...docs.map((doc) => ({ value: doc, label: doc }))]} />
      </div>}
      <DataTable data={rows} columns={columns} getRowId={(row) => String(row.id)} emptyState={<EmptyState title="Trang này chưa có bút toán khớp" />} />
      <p className="text-xs text-muted">Số trang bên dưới là của sổ điểm theo bộ lọc, không phải tổng bút toán của lượt đổi.</p>
      <Pagination pagination={query.data} onPageChange={setPage} onPageSizeChange={(size) => { setSize(size); setPage(0); }} />
    </>}
  </section>;
}

function ledgerType(type: string) {
  switch (type) {
    case 'REDEEM':
    case 'REDEMPTION_DEBIT': return 'Trừ điểm đổi quà';
    case 'REDEMPTION_REVERSAL':
    case 'REDEMPTION_REFUND': return 'Hoàn điểm đổi quà';
    default: return type;
  }
}
