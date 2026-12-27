import { useEffect, useRef, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { Button, Modal, Select } from '@/shared/components/ui';
import { EmptyState } from '@/shared/components/feedback';
import { Pagination } from '@/shared/components/table';
import { useAuthStore } from '@/shared/stores/authStore';
import { toast } from '@/shared/stores/uiStore';
import { formatDateTimeSeconds } from '@/shared/utils/formatDate';
import {
  useEligibleAssignees, useOperationsCapabilities, useOperationsHistory, useOperationsMutation,
  useOperationsRecovery, useRedemptionOperations,
} from '../hooks/useLoyaltyOperations';
import {
  assignmentLabel, canCommand, destinationPreparation, operationsHistoryLabel, opsActionLabels, prepLabel, recoverCommand, safeRevision,
  visibleOperationsActions, type SafeOperationsRecovery,
} from '../lib/loyaltyOperationsModel';
import { backendCode, forbidden, loyaltyErrorText } from '../lib/loyaltyModel';
import type { OperationsAction, OperationsCapabilities, OperationsCommand, OperationsState, RedemptionOperations } from '../types/loyaltyOperations.types';
import { LoyaltyReadState } from './LoyaltyReadState';

type Selection =
  | { kind: 'new'; action: OperationsAction; revision: number }
  | { kind: 'replay'; recovery: SafeOperationsRecovery };

const fresh = <T,>(query: { isFetchedAfterMount: boolean; isError: boolean; data: T | undefined }) =>
  query.isFetchedAfterMount && !query.isError ? query.data : undefined;

function selectionAuthorized(selection: Selection, cap: OperationsCapabilities | undefined, role: unknown) {
  if (selection.kind === 'new') return visibleOperationsActions([selection.action], cap, role).includes(selection.action);
  return canCommand(cap, recoverCommand(selection.recovery, ''), role);
}

export function RedemptionOperationsPanel({ id }: { id: string }) {
  const role = useAuthStore(s => s.role);
  const ops = useRedemptionOperations(id);
  const capabilities = useOperationsCapabilities();
  const cap = fresh(capabilities);
  const state = fresh(ops);
  const recovery = useOperationsRecovery(id);
  const checkRecovery = recovery.check;
  const [selection, setSelection] = useState<Selection>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const restoreFocus = () => requestAnimationFrame(() => {
    if (!triggerRef.current?.isConnected) titleRef.current?.focus({ preventScroll: true });
  });
  const close = () => {
    setSelection(undefined);
    recovery.check();
    restoreFocus();
  };
  const open = (next: Selection) => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelection(next);
  };
  const authorized = selection && selectionAuthorized(selection, cap, role);

  useEffect(() => {
    if (selection && (!authorized || ops.isError)) {
      checkRecovery();
      requestAnimationFrame(() => {
        if (!triggerRef.current?.isConnected) titleRef.current?.focus({ preventScroll: true });
        setSelection(undefined);
      });
    }
  }, [selection, authorized, ops.isError, checkRecovery]);

  const actions = safeRevision(state?.revision) ? visibleOperationsActions(state?.allowedActions, cap, role) : [];
  const pending = recovery.pending;
  const allowRecovery = pending && canCommand(cap, recoverCommand(pending, ''), role);
  return <section data-frame="LOY-107" data-testid="loy-operations-panel" aria-labelledby="loy-operations-title"
      className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4 sm:px-5">
      <h2 id="loy-operations-title" ref={titleRef} tabIndex={-1} className="flex items-center gap-2 font-semibold text-ink">
        <ClipboardList className="size-4" aria-hidden /> Phân công và chuẩn bị
      </h2>
      <Button variant="ghost" size="sm" onClick={() => { void ops.refetch(); void capabilities.refetch(); recovery.check(); }}>
        Tải lại thông tin
      </Button>
    </header>
    {!state ? <LoyaltyReadState error={ops.error} retry={() => void ops.refetch()} /> : <div className="min-w-0 space-y-4 p-4 sm:p-5">
      <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-muted">Người phụ trách</dt>
          <dd data-testid="loy-assignee" className="mt-1 break-all font-medium text-ink">{assignmentLabel(state)}</dd>
          {state.assignmentKnown && state.assigneeId && !state.assigneeEligible && <p role="status" className="mt-1 text-xs font-medium text-warning-700">Không còn đủ điều kiện. Quản lý có thể phân công lại khi trạng thái cho phép.</p>}
        </div>
        <div><dt className="text-muted">Trạng thái chuẩn bị</dt><dd data-testid="loy-preparation" className="mt-1 font-medium text-ink">{prepLabel(state.preparation)}</dd></div>
        <div className="min-w-0"><dt className="text-muted">Chu kỳ</dt><dd className="mt-1 break-all font-medium">{state.cycleId ?? 'Không rõ (UNKNOWN)'}</dd></div>
        <div><dt className="text-muted">Phiên bản phân công</dt><dd data-testid="loy-operations-revision" className="mt-1 font-medium tabular-nums">{safeRevision(state.revision) ? state.revision : 'Vượt giới hạn số chính xác'}</dd></div>
      </dl>
      <p className="rounded-md border border-primary-200 bg-primary-50 p-3 text-sm text-primary-700">
        Phân công không cấp thêm quyền. Trạng thái ACCEPTED vẫn là điểm bắt đầu bàn giao; không cần sẵn sàng mới được bàn giao.
      </p>
      {!cap && <div role="status" className="text-sm text-muted">
        Chưa xác minh quyền phân công hoặc chuẩn bị. {capabilities.isError && <button className="underline" onClick={() => void capabilities.refetch()}>Kiểm tra quyền</button>}
      </div>}
      {recovery.failed && <p role="alert" className="text-sm text-danger-700">Không đọc được mã yêu cầu đang đối chiếu. Chưa cho phép gửi yêu cầu mới.</p>}
      {pending ? <div className="rounded-md border border-line p-3">
        <p className="text-sm font-medium">Có yêu cầu phân công hoặc chuẩn bị chưa rõ kết quả.</p>
        <p className="mt-1 text-xs text-muted">Kiểm tra lại đúng yêu cầu và lý do ban đầu; không tạo mã yêu cầu mới.</p>
        {allowRecovery && <Button className="mt-2" size="sm" variant="secondary" data-testid="loy-recover"
          onClick={() => open({ kind: 'replay', recovery: pending })}>Khôi phục yêu cầu trước</Button>}
      </div> : <div className="flex flex-wrap gap-2">
        {actions.map(action => <Button size="sm" variant="secondary" key={action} data-testid={'loy-action-' + action}
          disabled={!recovery.verified} onClick={() => open({ kind: 'new', action, revision: state.revision })}>
          {opsActionLabels[action]}</Button>)}
        {state && !safeRevision(state.revision) && <p role="alert" className="text-sm text-danger-700">Phiên bản không thể biểu diễn chính xác. Không gửi lệnh thay đổi.</p>}
        {actions.length === 0 && cap && <span className="text-sm text-muted">Không có thao tác phân công hoặc chuẩn bị được phép ở trạng thái hiện tại.</span>}
      </div>}
      <Button size="sm" variant="ghost" aria-expanded={historyOpen} onClick={() => setHistoryOpen(value => !value)}>
        {historyOpen ? 'Ẩn lịch sử phân công và chuẩn bị' : 'Xem lịch sử phân công và chuẩn bị'}
      </Button>
      {historyOpen && <OperationsHistoryList id={id} />}
    </div>}
    {state && selection && authorized && <OperationsDialog id={id} state={state} selection={selection} close={close}
      refreshed={() => { void ops.refetch(); void capabilities.refetch(); }} />}
  </section>;
}

function OperationsDialog({ id, state, selection, close, refreshed }: {
  id: string; state: RedemptionOperations; selection: Selection; close: () => void; refreshed: () => void;
}) {
  const assign = selection.kind === 'new' && selection.action === 'ASSIGN';
  const assignees = useEligibleAssignees(assign);
  const eligible = fresh(assignees);
  const [assigneeId, setAssigneeId] = useState('');
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<OperationsCommand>();
  const [validation, setValidation] = useState('');
  const write = useOperationsMutation(id);
  const blocked = forbidden(write.error) || ['CONCURRENT_MODIFICATION', 'LOYALTY_INVALID_TRANSITION', 'VALIDATION_ERROR'].includes(backendCode(write.error) ?? '');
  const title = selection.kind === 'replay' ? 'Khôi phục yêu cầu trước' : opsActionLabels[selection.action];
  const changed = selection.kind === 'new' && state.revision !== selection.revision;
  function reviewCommand() {
    if (!reason.trim() || reason.length > 500) { setValidation('Nhập lý do không rỗng, tối đa 500 ký tự.'); return; }
    if (selection.kind === 'replay') {
      setReview(recoverCommand(selection.recovery, reason.trim()));
    } else if (selection.action === 'ASSIGN' || selection.action === 'UNASSIGN') {
      if (assign && !eligible?.some(a => a.id === assigneeId)) { setValidation('Chọn người đang đủ điều kiện.'); return; }
      setReview({ kind: 'assignment', body: { revision: selection.revision, assigneeId: assign ? assigneeId : null, reason: reason.trim() } });
    } else {
      const preparation = destinationPreparation(selection.action);
      if (!preparation) return;
      setReview({ kind: 'preparation', body: { revision: selection.revision, preparation, reason: reason.trim() } });
    }
    setValidation('');
  }
  async function submit() {
    if (!review || write.isPending || blocked || (changed && !write.isError)) return;
    try {
      await write.mutateAsync(review);
      toast.success('Máy chủ đã xác nhận yêu cầu. Đang tải phiên bản hiện tại.');
      refreshed();
      close();
    } catch { /* keep immutable command for deliberate same-key retry */ }
  }
  return <Modal open onClose={close} closeDisabled={write.isPending} title={title}
    description={review ? 'Đối chiếu thay đổi trước khi gửi.' : 'Máy chủ kiểm tra quyền, trạng thái và phiên bản hiện tại.'}
    footer={<>
      <Button variant="secondary" disabled={write.isPending} onClick={close}>Đóng</Button>
      {!review && <Button type="submit" form="loy-operations-form" disabled={changed || (assign && !eligible)}>Xem lại</Button>}
      {review && !write.isError && !changed && <Button variant="secondary" disabled={write.isPending} onClick={() => setReview(undefined)}>Chỉnh lại</Button>}
      {(blocked || changed && !write.isError) && <Button onClick={() => { refreshed(); close(); }}>Tải lại phiên bản</Button>}
      {review && !blocked && (!changed || write.isError) && <Button data-testid="loy-operation-confirm" disabled={write.isPending} onClick={() => void submit()}>
        {write.isPending ? 'Đang gửi…' : write.isError ? 'Kiểm tra lại đúng yêu cầu' : 'Xác nhận'}
      </Button>}
    </>}>
    {changed && !write.isError && <p role="alert" className="mb-3 text-sm text-danger-700">Phiên bản đã thay đổi. Tải lại trước khi tạo yêu cầu mới.</p>}
    {review ? <dl className="space-y-3 break-words text-sm">
      <div><dt className="font-semibold">Phiên bản yêu cầu</dt><dd>{review.body.revision}</dd></div>
      <div><dt className="font-semibold">Giá trị xác nhận</dt><dd>{review.kind === 'assignment' ? review.body.assigneeId ?? 'Bỏ phân công' : prepLabel(review.body.preparation)}</dd></div>
      <div><dt className="font-semibold">Lý do</dt><dd>{review.body.reason}</dd></div>
    </dl> : <form id="loy-operations-form" className="space-y-4 min-w-0" onSubmit={(event) => { event.preventDefault(); reviewCommand(); }}>
      {assign && <div>
        <label htmlFor="loy-assignee-select" className="text-sm font-medium">Người phụ trách đủ điều kiện</label>
        {!eligible ? <LoyaltyReadState error={assignees.error} retry={() => void assignees.refetch()} /> : eligible.length === 0
          ? <p role="status" className="text-sm text-muted">Không có nhân viên đang đủ điều kiện.</p>
          : <Select id="loy-assignee-select" className="min-w-0" value={assigneeId} required placeholder="Chọn nhân viên"
            options={eligible.map(a => ({ value: a.id, label: a.displayName || a.id }))} onChange={e => setAssigneeId(e.target.value)} />}
      </div>}
      {selection.kind === 'replay' && <p className="break-words text-sm">Giữ phiên bản {selection.recovery.revision}. Nhập lại đúng lý do khi gửi trước đó; không lưu lý do vào bộ nhớ trình duyệt.</p>}
      <div className="space-y-1">
        <label htmlFor="loy-operations-reason" className="text-sm font-medium">Lý do <span aria-hidden>*</span></label>
        <textarea id="loy-operations-reason" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)}
          className="min-h-24 w-full rounded-md border border-control bg-surface p-3 text-sm outline-primary-600" />
        <p className="text-xs text-muted">{reason.length}/500 ký tự</p>
      </div>
      {validation && <p role="alert" className="text-sm text-danger-700">{validation}</p>}
    </form>}
    {write.isError && <p role="alert" className="mt-3 text-sm text-danger-700">{loyaltyErrorText(write.error)}</p>}
  </Modal>;
}

function StateHistory({ state }: { state: OperationsState | null }) {
  return <div className="min-w-0 break-all text-xs space-y-1">
    <p>Người phụ trách: {assignmentLabel(state)}</p><p>Chuẩn bị: {prepLabel(state?.preparation)}</p>
    <p>Chu kỳ: {state?.cycleId ?? 'Không rõ (UNKNOWN)'}</p>
  </div>;
}

function OperationsHistoryList({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const query = useOperationsHistory(id, { page, size }, true);
  const data = fresh(query);
  if (!data) return <LoyaltyReadState error={query.error} retry={() => void query.refetch()} />;
  return <section className="min-w-0 space-y-3 border-t border-line pt-3" aria-label="Lịch sử phân công và chuẩn bị">
    {data.items.length === 0 ? <EmptyState title="Chưa ghi nhận lịch sử phân công và chuẩn bị" /> : <ol className="divide-y divide-line">
      {data.items.map(row => <li key={row.revision} className="min-w-0 break-words py-3 text-sm space-y-2">
        <p className="font-medium">{operationsHistoryLabel(row.action)} · Phiên bản {row.revision}</p>
        <p className="text-xs text-muted">{formatDateTimeSeconds(row.occurredAt)} · Mã người thao tác {row.actorId ?? 'Không rõ'} · Phạm vi {row.scope}</p>
        {row.reason && <p>Lý do: {row.reason}</p>}
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          <div><p className="font-medium">Trước</p><StateHistory state={row.before} /></div>
          <div><p className="font-medium">Sau</p><StateHistory state={row.after} /></div>
        </div>
      </li>)}
    </ol>}
    <Pagination pagination={data} onPageChange={setPage} onPageSizeChange={value => { setSize(value); setPage(0); }} />
  </section>;
}
