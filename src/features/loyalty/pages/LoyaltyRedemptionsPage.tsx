import { useState } from 'react';
import { Link } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { DataTable, Pagination, type ColumnDef } from '@/shared/components/table';
import { Badge, Button, Input, Select } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/utils/formatDate';
import { LoyaltyTabs } from '../components/LoyaltyTabs';
import { LoyaltyReadState } from '../components/LoyaltyReadState';
import { useOperationsList } from '../hooks/useLoyaltyOperations';
import { assignmentLabel, prepLabel } from '../lib/loyaltyOperationsModel';
import { useRedemptions } from '../hooks/useLoyalty';
import { useLoyaltyPaging } from '../hooks/useLoyaltyPaging';
import { forbidden, idPattern, pointText, redemptionLabel } from '../lib/loyaltyModel';
import { redemptionStatuses, type Redemption, type RedemptionStatus } from '../types/loyalty.types';

const isStatus = (value: string | null): value is RedemptionStatus => value !== null && Object.prototype.hasOwnProperty.call(redemptionStatuses, value);

export function LoyaltyRedemptionsPage() {
  const paging = useLoyaltyPaging();
  const requestedStatus = paging.params.get('status');
  const status = isStatus(requestedStatus) ? requestedStatus : undefined;
  const reviewValue = paging.params.get('reviewRequired');
  const reviewRequired = reviewValue === 'true' ? true : reviewValue === 'false' ? false : undefined;
  const customerParam = paging.params.get('customerId') ?? '';
  const customerId = idPattern.test(customerParam) ? customerParam : undefined;
  const invalidCustomer = Boolean(customerParam && !customerId);
  const query = useRedemptions({ page: paging.page, size: paging.size, customerId, status, reviewRequired }, !invalidCustomer);
  const back = routes.loyalty.redemptions + (paging.params.size ? '?' + paging.params.toString() : '');
  const operations = useOperationsList(!query.isError ? query.data?.items.map(item => item.redemptionId) ?? [] : [], !invalidCustomer);
  const operationalRows = operations.isFetchedAfterMount && !operations.isError && Array.isArray(operations.data) ? operations.data : undefined;
  const columns: ColumnDef<Redemption>[] = [
    { id: 'identity', header: 'Quà / Mã lượt đổi', cell: ({ row: { original } }) =>
      <div className="min-w-44 max-w-72 whitespace-normal break-words">
        <p className="font-semibold">{original.rewardName}</p>
        <p className="mt-1 text-xs text-muted">{original.redemptionId}</p>
      </div> },
    { id: 'customer', header: 'Mã hồ sơ khách', cell: ({ row: { original } }) => <span className="block max-w-44 whitespace-normal break-all text-xs text-muted">{original.customerId}</span> },
    { id: 'points', header: 'Điểm đã ghi nhận', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{pointText(original.points)}</span> },
    { id: 'status', header: 'Trạng thái', cell: ({ row: { original } }) => <div className="flex max-w-44 flex-wrap gap-1">
      <Badge variant={original.status === 'FULFILLED' ? 'success' : 'primary'}>{redemptionLabel(original.status)}</Badge>
      {original.reviewRequired && <Badge variant="warning">Cần xem xét</Badge>}
    </div> },
    { id: 'operations', header: 'Phân công và chuẩn bị', cell: ({ row: { original } }) => {
      const state = operationalRows?.find(item => item.redemptionId === original.redemptionId);
      return <div className="min-w-36 max-w-56 break-all whitespace-normal text-xs space-y-1" data-testid={'loy-queue-operations-' + original.redemptionId}>
        {state ? <>
          <p className="font-medium">{assignmentLabel(state)}</p>
          {state.assignmentKnown && state.assigneeId && !state.assigneeEligible && <p className="text-warning-700">Không còn đủ điều kiện</p>}
          <p>{prepLabel(state.preparation)}</p>
        </> : <p className="text-muted">{operations.isError ? 'Không tải được metadata' : 'Chưa xác minh metadata'}</p>}
        <Link to={routes.loyalty.redemptionDetail(original.redemptionId)} state={{ back }} className="break-normal text-primary-700 underline">Chi tiết thao tác</Link>
      </div>;
    } },
    { id: 'accepted', header: 'Tiếp nhận', cell: ({ row: { original } }) => <span className="whitespace-nowrap">{formatDateTime(original.acceptedAt)}</span> },
    { id: 'received', header: 'Khách nhận', cell: ({ row: { original } }) => <span className="whitespace-nowrap">{original.receivedAt ? formatDateTime(original.receivedAt) : 'Chưa ghi nhận'}</span> },
    { id: 'detail', header: 'Chi tiết', cell: ({ row: { original } }) => <Link state={{ back }} className="whitespace-nowrap font-medium text-primary-700 hover:underline" to={routes.loyalty.redemptionDetail(original.redemptionId)} aria-label={`Xem lượt đổi ${original.redemptionId}`}>Xem</Link> },
  ];
  const ready = !query.isError && query.data;
  return <div className="space-y-5">
    <PageHeader title="Lượt đổi quà" description="Theo dõi từ khi hệ thống tiếp nhận đến khi khách xác nhận nhận quà." />
    <LoyaltyTabs />
    {!forbidden(query.error) && <QueueFilters key={customerParam} customer={customerParam} status={status ?? ''} review={reviewValue ?? ''}
        apply={(customerId) => paging.update({ customerId, page: 0 })}
        changeStatus={(status) => paging.update({ status, page: 0 })}
        changeReview={(reviewRequired) => paging.update({ reviewRequired, page: 0 })}
        clear={() => paging.update({ customerId: undefined, status: undefined, reviewRequired: undefined, page: 0 })} />}
    {invalidCustomer ? <EmptyState title="Bộ lọc mã khách chưa hợp lệ" message="Sửa hoặc bỏ mã hồ sơ khách để tải lượt đổi." /> :
      !ready ? <LoyaltyReadState error={query.error} retry={() => void query.refetch()} /> : <>
      {operations.isError && <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Chưa tải được thông tin phân công và chuẩn bị. <Button variant="ghost" size="sm" onClick={() => void operations.refetch()}>Tải lại metadata</Button>
      </div>}
      <DataTable columns={columns} data={ready.items} getRowId={(row) => row.redemptionId} emptyState={<EmptyState title="Không có lượt đổi phù hợp" message="Thử đổi bộ lọc hoặc kiểm tra lại mã hồ sơ khách." />} />
      <Pagination pagination={ready} onPageChange={(page) => paging.update({ page })} onPageSizeChange={(size) => paging.update({ size, page: 0 })} />
    </>}
  </div>;
}

function QueueFilters({ customer, status, review, apply, changeStatus, changeReview, clear }: {
  customer: string; status: string; review: string; apply: (id?: string) => void;
  changeStatus: (status: string) => void; changeReview: (review: string) => void; clear: () => void;
}) {
  const [input, setInput] = useState(customer);
  const [invalid, setInvalid] = useState(Boolean(customer && !idPattern.test(customer)));
  return <div className="grid min-w-0 gap-3 rounded-lg border border-line bg-surface p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] md:items-start">
    <form className="min-w-0 space-y-1" onSubmit={(event) => {
      event.preventDefault();
      const value = input.trim();
      const invalid = Boolean(value && !idPattern.test(value));
      setInvalid(invalid);
      if (!invalid) apply(value || undefined);
    }}>
      <label htmlFor="loyalty-customer-filter" className="text-xs font-medium">Mã hồ sơ khách</label>
      <div className="flex min-w-0 gap-2">
        <div className="min-w-0 flex-1"><Input id="loyalty-customer-filter" value={input} error={invalid} aria-describedby={invalid ? 'customer-filter-error' : undefined} onChange={(event) => setInput(event.target.value)} /></div>
        <Button type="submit" variant="secondary" className="shrink-0">Lọc</Button>
      </div>
      {invalid && <p id="customer-filter-error" className="text-xs text-danger-700">Nhập mã hồ sơ khách hợp lệ (UUID).</p>}
    </form>
    <div className="min-w-0 space-y-1">
      <label htmlFor="loyalty-status-filter" className="text-xs font-medium">Trạng thái</label>
      <Select id="loyalty-status-filter" value={status} options={[{ value: '', label: 'Tất cả trạng thái' }, ...Object.entries(redemptionStatuses).map(([value, label]) => ({ value, label }))]} onChange={(event) => changeStatus(event.target.value)} />
    </div>
    <div className="min-w-0 space-y-1">
      <label htmlFor="loyalty-review-filter" className="text-xs font-medium">Xem xét</label>
      <Select id="loyalty-review-filter" value={review} options={[{ value: '', label: 'Tất cả' }, { value: 'true', label: 'Cần xem xét' }, { value: 'false', label: 'Không cần xem xét' }]} onChange={(event) => changeReview(event.target.value)} />
    </div>
    <Button variant="ghost" className="md:mt-6" onClick={() => { setInput(''); setInvalid(false); clear(); }}>Bỏ lọc</Button>
  </div>;
}
