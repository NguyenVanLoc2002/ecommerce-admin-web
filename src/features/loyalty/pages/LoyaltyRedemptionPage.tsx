import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Gift, ReceiptText, Truck } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState, NotFoundState } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout/useBreadcrumbLabel';
import { Badge, Button } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/utils/formatDate';
import { LoyaltyReadState } from '../components/LoyaltyReadState';
import { RedemptionActionModal } from '../components/RedemptionActionModal';
import { RedemptionLedger } from '../components/RedemptionLedger';
import { RedemptionOperationsPanel } from '../components/RedemptionOperationsPanel';
import { useLoyaltyCapabilities, useRedemption } from '../hooks/useLoyalty';
import { allowedActions, canPerformAction, eventLabel, forbidden, hasLoyaltyPermission, idPattern, pointText, redemptionLabel } from '../lib/loyaltyModel';
import { actionLabels, type RedemptionAction } from '../types/loyalty.types';

export function LoyaltyRedemptionPage() {
  const { redemptionId } = useParams();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const id = redemptionId && idPattern.test(redemptionId) ? redemptionId : undefined;
  useBreadcrumbLabel(id ? location.pathname : undefined, id ? 'Chi tiết lượt đổi quà' : undefined);
  const query = useRedemption(id);
  const capabilities = useLoyaltyCapabilities();
  const permissions = capabilities.isFetchedAfterMount && !capabilities.isError ? capabilities.data : undefined;
  const [selection, setSelection] = useState<{ id: string; action: RedemptionAction }>();
  useEffect(() => {
    if (selection && !canPerformAction(permissions, selection.action)) setSelection(undefined);
  }, [permissions, selection]);
  if (!id) return <NotFoundState />;
  if (forbidden(capabilities.error)) return <LoyaltyReadState error={capabilities.error} />;
  if (query.isError || !query.data) return <LoyaltyReadState error={query.error} retry={() => void query.refetch()} />;
  const redemption = query.data;
  const canHistory = hasLoyaltyPermission(permissions, 'HISTORY');
  const ledger = canHistory && params.get('tab') === 'ledger';
  const candidate: unknown = (location.state as { back?: unknown } | null)?.back;
  const back = typeof candidate === 'string' && (candidate === routes.loyalty.redemptions || candidate.startsWith(routes.loyalty.redemptions + '?'))
    ? candidate : routes.loyalty.redemptions;
  const setTab = (showLedger: boolean) => setParams((current) => {
    const updated = new URLSearchParams(current);
    if (showLedger) updated.set('tab', 'ledger');
    else updated.delete('tab');
    return updated;
  });
  const actions = allowedActions(redemption, permissions);
  const close = () => setSelection(undefined);
  const refresh = () => void query.refetch();
  return <div className="min-w-0 space-y-5">
    <Link to={back} className="inline-flex items-center gap-2 text-sm font-medium text-primary-700 hover:underline"><ArrowLeft className="size-4" /> Về lượt đổi quà</Link>
    <PageHeader title="Chi tiết lượt đổi quà" description={redemption.redemptionId} actions={
      <div className="flex flex-wrap gap-2">
        <Badge variant={redemption.status === 'FULFILLED' ? 'success' : 'primary'}>{redemptionLabel(redemption.status)}</Badge>
        {redemption.reviewRequired && <Badge variant="warning">Cần xem xét</Badge>}
      </div>
    } />
    <section className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5" aria-label="Tổng quan lượt đổi">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Fact label="Quà đã ghi nhận">{redemption.rewardName}</Fact>
        <Fact label="Điểm lúc tiếp nhận">{pointText(redemption.points)}</Fact>
        <Fact label="Tiếp nhận">{formatDateTime(redemption.acceptedAt)}</Fact>
        <Fact label="Khách đã nhận">{redemption.receivedAt ? formatDateTime(redemption.receivedAt) : 'Chưa ghi nhận'}</Fact>
      </div>
    </section>

    <nav aria-label="Nội dung lượt đổi" className="flex flex-wrap gap-2 border-b border-line pb-2">
      <Button size="sm" variant={ledger ? 'ghost' : 'secondary'} aria-pressed={!ledger} onClick={() => setTab(false)}>Chi tiết</Button>
      {canHistory && <Button size="sm" variant={ledger ? 'secondary' : 'ghost'} aria-pressed={ledger} onClick={() => setTab(true)}>Sổ điểm</Button>}
    </nav>
    {ledger ? <RedemptionLedger key={redemption.redemptionId} redemption={redemption} /> : <>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4">
          {hasLoyaltyPermission(permissions, 'READ') && <RedemptionOperationsPanel key={id} id={id} />}
          <Card title="Bàn giao" icon={<Truck className="size-4" />}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Fact label="Mốc bàn giao">{formatDateTime(redemption.targetAt)}</Fact>
              <Fact label="Thời điểm nhận thực tế">{redemption.receivedAt ? formatDateTime(redemption.receivedAt) : 'Chưa xác nhận'}</Fact>
            </div>
            {redemption.delivery
              ? <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
                <Fact label="Người nhận">{redemption.delivery.receiverName}</Fact>
                <Fact label="Điện thoại nhận">{redemption.delivery.phoneNumber}</Fact>
                <Fact label="Địa chỉ lúc tiếp nhận">{redemption.delivery.fullAddress}</Fact>
              </div>
              : <p className="text-sm text-muted">API không cung cấp thông tin giao nhận cho lượt đổi này.</p>}
            {actions.length > 0 && <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              {actions.map((action) => <Button key={action} variant="secondary" size="sm" onClick={() => setSelection({ id, action })}>{actionLabels[action]}</Button>)}
            </div>}
            {!hasLoyaltyPermission(permissions, 'READ') && <p className="text-sm text-muted">Chưa xác minh quyền thao tác. <button className="text-primary-700 underline" onClick={() => void capabilities.refetch()}>Kiểm tra lại quyền</button></p>}
          </Card>
          <Card title="Lịch sử xử lý" icon={<ReceiptText className="size-4" />}>
            {redemption.events.length === 0 ? <EmptyState title="Chưa có sự kiện xử lý" /> : (
              <ol className="divide-y divide-line">
                {redemption.events.map((event, index) => (
                  <li key={`${event.occurredAt}:${index}`} className="break-words py-3 first:pt-0 last:pb-0">
                    <p className="font-semibold">{eventLabel(event.action)}</p>
                    <p className="mt-1 text-xs text-muted">{formatDateTime(event.occurredAt)}</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {event.reason && <Fact label="Lý do">{event.reason}</Fact>}
                      {event.documentRef && <Fact label="Chứng từ">{event.documentRef}</Fact>}
                      {event.actorId && <Fact label="Mã người thao tác">{event.actorId}</Fact>}
                      <Fact label="Điểm khả dụng trước → sau">{pointText(event.availableBefore)} → {pointText(event.availableAfter)}</Fact>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <Card title="Quà và hồ sơ khách" icon={<Gift className="size-4" />}>
            <Fact label="Mã hồ sơ khách"><Link to={routes.customers.detail(redemption.customerId) + '?tab=membership'} className="break-all text-primary-700 underline">{redemption.customerId}</Link></Fact>
            <Fact label="Mã quà">{redemption.rewardId}</Fact>
            <Fact label="Mã chương trình">{redemption.programId}</Fact>
            <Fact label="Phiên bản quà lúc tiếp nhận">{redemption.rewardVersion}</Fact>
          </Card>
          <Card title="Đối soát điểm và quà" icon={<ReceiptText className="size-4" />}>
            <Fact label="Điểm khả dụng hiện tại (API)">{pointText(redemption.availablePoints)}</Fact>
            <Fact label="Ghi nhận hủy/hoàn điểm">{
              redemption.status === 'REFUNDED' ? 'Đã hoàn điểm' : redemption.status === 'CANCELLED' ? 'Đã hủy; đối chiếu bút toán hoàn điểm trong sổ' : 'Chưa ghi nhận hoàn điểm'
            }</Fact>
            <Fact label="Nhập lại quà">{
              redemption.restockPending === true ? 'Chờ xác nhận nhập lại'
                : redemption.events.some((entry) => entry.action === 'CONFIRM_RESTOCK') ? 'Đã có sự kiện xác nhận nhập lại'
                : 'Không ghi nhận đang chờ; xem chứng từ để đối chiếu'
            }</Fact>
            {canHistory && <Button size="sm" variant="secondary" onClick={() => setTab(true)}>Xem sổ điểm liên kết</Button>}
          </Card>
        </div>
      </div>
    </>}
    {selection?.id === id && canPerformAction(permissions, selection.action) && <RedemptionActionModal key={selection.action} redemption={redemption} action={selection.action} close={close} refresh={refresh} />}
  </div>;
}

function Card({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
    <h2 className="flex items-center gap-2 font-semibold text-ink">{icon}{title}</h2>
    {children}
  </section>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <dl className="min-w-0 break-words text-sm"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 font-medium text-ink">{children ?? 'Chưa có dữ liệu'}</dd></dl>;
}
