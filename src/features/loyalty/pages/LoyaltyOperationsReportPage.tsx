import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ClipboardList, Gift, History, ReceiptText } from 'lucide-react';
import { routes } from '@/constants/routes';
import { EmptyState, ForbiddenState } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout/useBreadcrumbLabel';
import { Pagination } from '@/shared/components/table';
import { Button, Input } from '@/shared/components/ui';
import { formatDateTimeSeconds } from '@/shared/utils/formatDate';
import { useAuthStore } from '@/shared/stores/authStore';
import { LoyaltyTabs } from '../components/LoyaltyTabs';
import { LoyaltyReadState } from '../components/LoyaltyReadState';
import { useLoyaltyCapabilities } from '../hooks/useLoyalty';
import {
  useOperationsActor, useOperationsCapabilities, useReportRows, useReportSnapshot,
} from '../hooks/useLoyaltyOperations';
import { backendCode, eventLabel, forbidden, hasLoyaltyPermission, redemptionLabel } from '../lib/loyaltyModel';
import { assignmentCoverage, assignmentLabel, isManager, reportCount, reportError, reportFilterError, signedPoints, vietnamReportDefaults } from '../lib/loyaltyOperationsModel';
import type { ReportFilter, ReportRow, ReportSection, ReportSnapshot, ReportSummary } from '../types/loyaltyOperations.types';
import type { RedemptionStatus } from '../types/loyalty.types';

const sections: { key: ReportSection; name: string }[] = [
  { key: 'ACCEPTED', name: 'Lượt tiếp nhận' },
  { key: 'WORKLOAD', name: 'Sự kiện đã ghi nhận' },
  { key: 'BACKLOG', name: 'Việc đang tồn' },
  { key: 'LEDGER', name: 'Bút toán điểm' },
];

export function LoyaltyOperationsReportPage() {
  const role = useAuthStore(s => s.role);
  const actor = useOperationsActor();
  const location = useLocation();
  useBreadcrumbLabel(location.pathname, 'Báo cáo tích điểm và đổi quà');
  const capability = useOperationsCapabilities();
  const refetchCapability = capability.refetch;
  const refreshPermission = useCallback(() => { void refetchCapability(); }, [refetchCapability]);
  if (!isManager(role)) return <ForbiddenState />;
  if (!capability.isFetchedAfterMount || capability.isError || !capability.data) {
    return <LoyaltyReadState error={capability.error} retry={() => void capability.refetch()} />;
  }
  if (!capability.data.reportRead || actor === null) return <ForbiddenState />;
  return <ReportContent key={actor} refreshPermission={refreshPermission} />;
}

function ReportContent({ refreshPermission }: { refreshPermission: () => void }) {
  const [filter, setFilter] = useState<ReportFilter>(vietnamReportDefaults);
  const [validation, setValidation] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<ReportSnapshot>();
  const [section, setSection] = useState<ReportSection>('ACCEPTED');
  const [paging, setPaging] = useState({ page: 0, size: 20 });
  const [expired, setExpired] = useState(false);
  const [denied, setDenied] = useState(false);
  const requestLock = useRef(false);
  const alive = useRef(true);
  const report = useReportSnapshot();
  const base = useLoyaltyCapabilities();
  const permissions = base.isFetchedAfterMount && !base.isError ? base.data : undefined;
  const canReadCase = hasLoyaltyPermission(permissions, 'READ');
  const canReadLedger = hasLoyaltyPermission(permissions, 'HISTORY');

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!snapshot) return;
    const remaining = Date.parse(snapshot.expiresAt) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) {
      requestAnimationFrame(() => setExpired(true));
      return;
    }
    const timer = window.setTimeout(() => setExpired(true), remaining);
    return () => window.clearTimeout(timer);
  }, [snapshot]);

  const visibleSnapshot = snapshot && !expired && !denied ? snapshot : undefined;
  const rows = useReportRows(visibleSnapshot?.token, { section, ...paging }, !!visibleSnapshot);
  const rowsForbidden = forbidden(rows.error);
  const rowsExpired = ['CONCURRENT_MODIFICATION', 'NOT_FOUND'].includes(backendCode(rows.error) ?? '');
  useEffect(() => {
    if (rowsForbidden) {
      requestAnimationFrame(() => {
        setDenied(true);
        setSnapshot(undefined);
        refreshPermission();
      });
    } else if (rowsExpired) {
      requestAnimationFrame(() => { setExpired(true); setSnapshot(undefined); });
    }
  }, [rowsForbidden, rowsExpired, refreshPermission]);

  async function submit() {
    if (requestLock.current) return;
    const request = { ...filter, programId: filter.programId?.trim() || undefined, rewardId: filter.rewardId?.trim() || undefined };
    const invalid = reportFilterError(request);
    setValidation(invalid);
    if (invalid) return;
    requestLock.current = true;
    setSnapshot(undefined);
    setExpired(false);
    setDenied(false);
    setSection('ACCEPTED');
    setPaging({ page: 0, size: 20 });
    try {
      const value = await report.mutateAsync(request);
      if (alive.current) setSnapshot(value);
    } catch { /* show explicit error; never auto-replay snapshot POST */ }
    finally { requestLock.current = false; }
  }

  const show = visibleSnapshot && !rowsForbidden && !rowsExpired ? visibleSnapshot : undefined;
  const pageData = !rows.isError && rows.isFetchedAfterMount ? rows.data : undefined;
  return <div className="min-w-0 space-y-5" data-frame="LOY-107" data-testid="loy-report">
    <PageHeader title="Báo cáo tích điểm và đổi quà" description="Báo cáo theo kỳ với thời điểm đối chiếu cố định. Dữ liệu không chứa thông tin giao nhận hoặc chứng từ." />
    <LoyaltyTabs />
    <form className="min-w-0 space-y-3 rounded-lg border border-line bg-surface p-4"
      onSubmit={event => { event.preventDefault(); void submit(); }}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="min-w-0 space-y-1 text-sm font-medium" htmlFor="loy-report-from">
          <span>Từ ngày (giờ Việt Nam)</span><Input type="date" id="loy-report-from" value={filter.fromDate ?? ''}
            onChange={e => setFilter(f => ({ ...f, fromDate: e.target.value }))} />
        </label>
        <label className="min-w-0 space-y-1 text-sm font-medium" htmlFor="loy-report-to">
          <span>Đến ngày (bao gồm)</span><Input type="date" id="loy-report-to" value={filter.toDate ?? ''}
            onChange={e => setFilter(f => ({ ...f, toDate: e.target.value }))} />
        </label>
        <label className="min-w-0 space-y-1 text-sm font-medium" htmlFor="loy-report-program">
          <span>Mã chương trình (tùy chọn)</span><Input id="loy-report-program" value={filter.programId ?? ''}
            onChange={e => setFilter(f => ({ ...f, programId: e.target.value }))} />
        </label>
        <label className="min-w-0 space-y-1 text-sm font-medium" htmlFor="loy-report-reward">
          <span>Mã quà (tùy chọn)</span><Input id="loy-report-reward" value={filter.rewardId ?? ''}
            onChange={e => setFilter(f => ({ ...f, rewardId: e.target.value }))} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" data-testid="loy-report-create" isLoading={report.isPending}>Tạo báo cáo kỳ</Button>
        <span className="text-xs text-muted">Mặc định 31 ngày · Tối đa 90 ngày · 2 bản báo cáo đang có hiệu lực cho mỗi người, hiệu lực 5 phút</span>
      </div>
      {validation && <p role="alert" className="text-sm text-danger-700">{validation}</p>}
    </form>
    {report.isPending && <LoyaltyReadState />}
    {report.isError && <p role="alert" className="rounded-md border border-line bg-surface p-4 text-sm text-danger-700">{reportError(report.error)}</p>}
    {expired || rowsExpired ? <p role="alert" className="rounded-lg border border-line bg-surface p-4">Báo cáo đã hết hạn hoặc không còn hiệu lực. Tạo báo cáo kỳ mới để tiếp tục.</p> : null}
    {denied || rowsForbidden ? <ForbiddenState /> : null}
    {show && <>
      <section className="min-w-0 rounded-lg border border-line bg-surface p-4 text-sm space-y-2" aria-label="Phạm vi dữ liệu tại thời điểm đối chiếu">
        <h2 className="font-semibold">Dữ liệu tại thời điểm đối chiếu</h2>
        <dl className="grid gap-3 min-w-0 sm:grid-cols-2">
          <div><dt className="text-muted text-xs">Kỳ tiếp nhận / ghi nhận / điểm</dt><dd>{show.filter.fromDate} đến {show.filter.toDate} · Giờ Việt Nam</dd></div>
          <div><dt className="text-muted text-xs">Thời điểm đối chiếu</dt><dd>{formatDateTimeSeconds(show.asOf)}</dd></div>
          <div className="min-w-0 break-all"><dt className="text-muted text-xs">Chương trình / quà</dt><dd>{show.filter.programId || 'Tất cả'} / {show.filter.rewardId || 'Tất cả'}</dd></div>
          <div><dt className="text-muted text-xs">Hết hiệu lực</dt><dd>{formatDateTimeSeconds(show.expiresAt)}</dd></div>
        </dl>
        <p className="text-xs text-muted">Việc đang tồn là toàn bộ trạng thái mở tại thời điểm đối chiếu (không giới hạn ngày), theo bộ lọc chương trình và quà. Dữ liệu thiếu không suy diễn từ hiện tại.</p>
      </section>
      <SummaryCards summary={show.summary} />
      <div className="min-w-0 rounded-lg border border-line bg-surface overflow-hidden">
        <nav aria-label="Nhóm chi tiết báo cáo" className="flex flex-wrap gap-2 border-b border-line p-3">
          {sections.map(item => <Button key={item.key} size="sm" variant={item.key === section ? 'secondary' : 'ghost'}
            data-testid={'loy-report-section-' + item.key} aria-pressed={item.key === section} onClick={() => {
              setSection(item.key); setPaging(p => ({ ...p, page: 0 }));
            }}>{item.name}</Button>)}
        </nav>
        <h2 className="px-4 pt-4 font-semibold text-ink">{sections.find(s => s.key === section)?.name}</h2>
        {rows.isError ? <div className="space-y-3 p-4">
          <p role="alert" className="text-danger-700 text-sm">{reportError(rows.error)} Chưa hiển thị chi tiết.</p>
          <Button variant="secondary" size="sm" onClick={() => void rows.refetch()}>Tải lại chi tiết của báo cáo hiện tại</Button>
        </div> : !pageData ? <LoyaltyReadState /> : <>
          {pageData.items.length ? <ReportRows rows={pageData.items} section={section} canReadCase={canReadCase} canReadLedger={canReadLedger} />
            : <EmptyState title="Không có bản ghi phù hợp trong nhóm này" />}
          <Pagination pagination={pageData} onPageChange={page => setPaging(p => ({ ...p, page }))}
            onPageSizeChange={size => setPaging({ page: 0, size: Math.min(size, 100) })} />
        </>}
      </div>
    </>}
    {!snapshot && !report.isPending && !report.isError && !expired && !denied && <EmptyState title="Chưa tạo báo cáo" message="Chọn kỳ và tạo báo cáo để xem số liệu tổng hợp." />}
  </div>;
}

function SummaryCards({ summary }: { summary: ReportSummary }) {
  return <section className="grid min-w-0 gap-4 md:grid-cols-2" aria-label="Tổng hợp theo cùng ảnh chụp">
    <Metric icon={<Gift className="size-4" />} title="Lượt tiếp nhận trong kỳ">
      <Fact label="Mã lượt đổi quà gốc" value={reportCount(summary.acceptedCount)} testid="loy-summary-accepted" />
      <p className="text-xs text-muted">Tính theo acceptedAt, không tính quà thay thế là lượt mới.</p>
    </Metric>
    <Metric icon={<History className="size-4" />} title="Khối lượng xử lý đã ghi nhận">
      <Fact label="Tổng sự kiện" value={reportCount(summary.recordedWorkloadCount)} testid="loy-summary-workload" />
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div><dt className="text-muted">Bàn giao lần đầu</dt><dd>{reportCount(summary.fulfilledCount)}</dd></div>
        <div><dt className="text-muted">Bàn giao thay thế</dt><dd>{reportCount(summary.replacementFulfilledCount)}</dd></div>
        <div><dt className="text-muted">Có bằng chứng phân công (kể cả chưa phân công)</dt><dd>{reportCount(summary.workloadAssignmentKnownCount)}</dd></div>
        <div><dt className="text-muted">Không rõ phân công</dt><dd>{reportCount(summary.workloadAssignmentUnknownCount)}</dd></div>
      </dl>
      <p className="text-xs font-medium text-muted" data-testid="loy-summary-assignment-coverage">{assignmentCoverage(summary.workloadAssignmentKnownCount, summary.workloadAssignmentUnknownCount)}</p>
      <MetricBreakdown values={summary.workloadByAction} label={eventLabel} />
      <p className="text-xs text-muted">Theo quyền và event occurredAt được ghi nhận, không phải thời điểm thực tế nhận quà.</p>
    </Metric>
    <Metric icon={<ClipboardList className="size-4" />} title="Việc đang tồn tại thời điểm đối chiếu">
      <Fact label="Lượt đang mở" value={reportCount(summary.backlogCount)} testid="loy-summary-backlog" />
      <MetricBreakdown values={summary.backlogByStatus} label={value => redemptionLabel(value as RedemptionStatus)} />
      <details className="min-w-0 border-t border-line pt-2">
        <summary className="cursor-pointer text-sm font-medium">Nhóm theo người phụ trách</summary>
        <div className="max-h-64 overflow-auto">
          <MetricBreakdown values={summary.backlogByAssignee} label={assigneeGroupLabel} />
        </div>
      </details>
      <details className="min-w-0 border-t border-line pt-2">
        <summary className="cursor-pointer text-sm font-medium">Theo trạng thái và người phụ trách</summary>
        <div className="max-h-64 overflow-auto">
          {summary.backlogByStatusAndAssignee ? Object.entries(summary.backlogByStatusAndAssignee).map(([status, breakdown]) =>
            <div key={status} className="pt-2">
              <p className="text-xs font-semibold">{redemptionLabel(status as RedemptionStatus)}</p>
              <MetricBreakdown values={breakdown} label={assigneeGroupLabel} />
            </div>
          ) : <p className="text-xs text-muted">Không có dữ liệu phân nhóm.</p>}
        </div>
      </details>
    </Metric>
    <Metric icon={<ReceiptText className="size-4" />} title="Điểm theo sổ điểm gốc">
      <dl className="grid min-w-0 gap-2 text-sm sm:grid-cols-3">
        <div><dt className="text-muted text-xs">Trừ điểm</dt><dd className="font-semibold tabular-nums">{signedPoints(summary.debitPoints)}</dd></div>
        <div><dt className="text-muted text-xs">Hoàn điểm</dt><dd className="font-semibold tabular-nums">{signedPoints(summary.reversalPoints)}</dd></div>
        <div><dt className="text-muted text-xs">Ròng</dt><dd data-testid="loy-summary-net" className="font-semibold tabular-nums">{signedPoints(summary.netPoints)}</dd></div>
      </dl>
      <p className="text-xs text-muted">Số bút toán ghi nhận: {reportCount(summary.ledgerEntryCount)}.</p>
      <p className="text-xs text-muted">Bút toán gốc trong sổ điểm, không tính lại điểm xét hạng.</p>
    </Metric>
  </section>;
}

function Metric({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return <div className="min-w-0 space-y-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
    <h2 className="flex gap-2 items-center font-semibold text-ink">{icon}{title}</h2>{children}
  </div>;
}
function Fact({ label, value, testid }: { label: string; value: string; testid: string }) {
  return <dl><dt className="text-xs text-muted">{label}</dt><dd data-testid={testid} className="text-xl font-semibold tabular-nums text-ink">{value}</dd></dl>;
}
const assigneeGroupLabel = (key: string) => key === 'UNKNOWN' ? 'Không rõ (UNKNOWN)' : key === 'UNASSIGNED' ? 'Chưa phân công' : key;

function MetricBreakdown({ values, label }: { values?: Record<string, number>; label: (key: string) => string }) {
  return values ? <dl className="space-y-1 border-t border-line pt-2 text-xs">
    {Object.entries(values).map(([key, value]) => <div key={key} className="flex justify-between gap-2">
      <dt className="min-w-0 break-all text-muted">{label(key)}</dt><dd className="shrink-0">{reportCount(value)}</dd>
    </div>)}
  </dl> : <p className="text-xs text-muted">Không có dữ liệu phân nhóm.</p>;
}

function ReportRows({ rows, section, canReadCase, canReadLedger }: {
  rows: ReportRow[]; section: ReportSection; canReadCase: boolean; canReadLedger: boolean;
}) {
  return <ul data-testid="loy-report-rows" className="divide-y divide-line">
    {rows.map(row => <li key={row.id} className="grid min-w-0 gap-2 p-4 text-sm md:grid-cols-2 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 space-y-1 break-all">
        <p className="text-xs text-muted">Mã lượt đổi</p><p className="font-medium">{row.redemptionId}</p>
        <p className="text-xs text-muted">Chương trình: {row.programId}</p><p className="text-xs text-muted">Quà: {row.rewardId}</p>
        <div className="flex flex-wrap gap-3 pt-1">
          {canReadCase && <Link className="break-normal font-medium text-primary-700 underline"
            to={routes.loyalty.redemptionDetail(row.redemptionId)}>Xem lượt đổi</Link>}
          {canReadLedger && section === 'LEDGER' && <Link className="break-normal font-medium text-primary-700 underline"
            to={routes.loyalty.redemptionDetail(row.redemptionId) + '?tab=ledger'}>Xem sổ điểm</Link>}
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-xs text-muted">{section === 'WORKLOAD' || section === 'LEDGER' ? 'Thời điểm ghi nhận' : section === 'ACCEPTED' ? 'Tiếp nhận' : 'Trạng thái hiện tại'}</p>
        <p>{row.occurredAt ? formatDateTimeSeconds(row.occurredAt) : 'Không có dữ liệu'}</p>
        {row.action && <p>{eventLabel(row.action)}</p>}
        {row.status && <p>{redemptionLabel(row.status as RedemptionStatus)}</p>}
        {section === 'LEDGER' && <p className="font-semibold tabular-nums">{signedPoints(row.pointsDelta)}</p>}
      </div>
      <div className="min-w-0 break-all space-y-1">
        {section === 'WORKLOAD' || section === 'BACKLOG' ? <>
          <p className="text-muted text-xs">{section === 'WORKLOAD' ? 'Người phụ trách lúc ghi nhận' : 'Người phụ trách tại thời điểm đối chiếu'}</p>
          <p>{assignmentLabel(row)}</p><p className="text-muted text-xs">Chu kỳ: {row.cycleId ?? 'Không rõ (UNKNOWN)'}</p>
        </> : <p className="text-xs text-muted">Không áp dụng quy gán người phụ trách.</p>}
      </div>
    </li>)}
  </ul>;
}