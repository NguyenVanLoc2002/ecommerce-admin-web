import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Outlet, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileCheck, RefreshCw } from 'lucide-react';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout/useBreadcrumbLabel';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { formatDateTime } from '@/shared/utils/formatDate';
import { queryKeys } from '@/constants/queryKeys';
import type { PaginatedResponse } from '@/shared/types/api.types';
import { useRefundCaseAccess, isRefundCaseDenied } from './useRefundCaseAccess';
import {
  refundCaseService,
  refundStates,
  type RefundAction,
  type RefundState,
  type RefundCase,
  type RefundCreate,
  type RefundCommand,
} from './refundCaseService';
import {
  actionLabels,
  availableAction,
  exactSourceMoney,
  verificationChronologyReady,
  chronologyBlockedMessage,
  evidenceSourceLabel,
  evidenceTime,
  permissionForAction,
  reasonLabels,
  refundMoney,
  stateLabels,
} from './refundPresentation';
import { useRefundCommand } from './useRefundCommand';
import { RefundCommandDialog } from './RefundCommandDialog';

const steps = ['Tra giao dịch', 'Tạo yêu cầu', 'Duyệt độc lập', 'Thực hiện', 'Đối soát'];
const baseOptions = { retry: false, refetchOnWindowFocus: true, refetchInterval: 15000 } as const;
const field = 'min-w-0 w-full rounded-md border border-control bg-white px-3 py-2 text-sm';
const panel = 'min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4';
type Dialog = { action: 'create' | RefundAction; item?: RefundCase; replay: boolean };

export function RefundCasesGuard() {
  const access = useRefundCaseAccess();
  if (!access.admin) return <Navigate to="/403" replace />;
  if (access.isPending || (access.isFetching && !access.isFetchedAfterMount))
    return (
      <p role="status" className="p-4">
        Đang kiểm tra quyền hoàn tiền…
      </p>
    );
  if (access.isError)
    return (
      <ErrorCard
        message="Không xác minh được quyền hoàn tiền."
        onRetry={() => void access.refetch()}
      />
    );
  return access.canRead ? <Outlet /> : <Navigate to="/403" replace />;
}

function StateBadge({ state }: { state: RefundState }) {
  const tone =
    state === 'SETTLED'
      ? 'bg-success-50 text-success-700'
      : state === 'UNKNOWN' || state === 'VERIFY_PENDING'
        ? 'bg-warning-50 text-warning-900'
        : 'bg-canvas text-ink';
  return (
    <span className={'inline-block rounded-md px-2 py-1 text-xs font-semibold ' + tone}>
      {stateLabels[state] || 'Chưa xác định'}
    </span>
  );
}
function KeyValues({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(140px,1fr)_minmax(0,2fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words [overflow-wrap:anywhere] font-medium">
            {value ?? '—'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function Pager<T>({
  data,
  page,
  onPage,
}: {
  data?: PaginatedResponse<T>;
  page: number;
  onPage: (page: number) => void;
}) {
  if (!data) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted pt-2 border-t border-line">
      <span>
        {data.totalItems} kết quả · Trang {page + 1} / {Math.max(data.totalPages, 1)}
      </span>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          Trước
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!data.hasNext}
          onClick={() => onPage(page + 1)}
        >
          Sau
        </Button>
      </div>
    </div>
  );
}
function RefundCasesList({
  paymentId,
  selected,
  onSelect,
}: {
  paymentId?: string;
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const access = useRefundCaseAccess();
  const [params, setParams] = useSearchParams();
  const [embeddedState, setEmbeddedState] = useState<RefundState>();
  const [embeddedPage, setEmbeddedPage] = useState(0);
  const rawState = paymentId ? embeddedState : params.get('state');
  const state = refundStates.find((s) => s === rawState);
  const parsedPage = Number(params.get('page') || 0);
  const page = paymentId
    ? embeddedPage
    : Number.isSafeInteger(parsedPage) && parsedPage >= 0
      ? parsedPage
      : 0;
  const list = useQuery({
    queryKey: [...access.key, 'list', paymentId || '', state || '', page],
    queryFn: ({ signal }) => refundCaseService.list(page, state, paymentId, signal),
    enabled: access.canRead,
    ...baseOptions,
  });
  const update = (next: RefundState | undefined, p: number) => {
    if (paymentId) {
      setEmbeddedState(next);
      setEmbeddedPage(p);
    } else {
      const query = new URLSearchParams(params);
      if (next) query.set('state', next);
      else query.delete('state');
      if (p) query.set('page', String(p));
      else query.delete('page');
      setParams(query, { replace: true });
    }
  };
  useEffect(() => {
    if (isRefundCaseDenied(list.error)) void access.refetch();
    // Only refetch capability on a new denied result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.error]);
  if (!access.canRead) return null;
  return (
    <section className={panel} aria-label="Danh sách yêu cầu hoàn">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Yêu cầu hoàn tiền ngoài quy trình đổi trả</h2>
          <p className="text-sm text-muted">Chỉ hiển thị dữ liệu từ hệ thống.</p>
        </div>
        <label className="text-sm font-medium space-y-1 min-w-0 w-full sm:w-56">
          Trạng thái
          <select
            value={state || ''}
            onChange={(e) =>
              update(
                refundStates.find((s) => s === e.target.value),
                0,
              )
            }
            className={field}
          >
            <option value="">Tất cả trạng thái</option>
            {refundStates.map((s) => (
              <option key={s} value={s}>
                {stateLabels[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.isPending ? (
        <p role="status" className="text-sm">
          Đang tải yêu cầu…
        </p>
      ) : list.isError ? (
        <ErrorCard
          message={
            isRefundCaseDenied(list.error)
              ? 'Không còn quyền đọc yêu cầu hoàn.'
              : 'Không tải được yêu cầu hoàn.'
          }
          onRetry={() => void list.refetch()}
        />
      ) : !list.data?.items.length ? (
        <p className="rounded-lg bg-canvas px-4 py-5 text-sm text-muted">
          Chưa có yêu cầu hoàn trong phạm vi này.
        </p>
      ) : (
        <div className="grid gap-2">
          {list.data.items.map((item) => {
            const details = (
              <>
                <span className="min-w-0">
                  <span className="font-semibold block text-primary-700 break-words [overflow-wrap:anywhere]">
                    {item.refundCode}
                  </span>
                  <span className="block text-xs text-muted break-words [overflow-wrap:anywhere]">
                    {item.paymentCode} · {item.orderCode}
                  </span>
                </span>
                <span className="tabular-nums font-semibold text-sm">
                  {refundMoney(item.amount, item.currency)}
                </span>
                <StateBadge state={item.state} />
              </>
            );
            const cls =
              'grid w-full min-w-0 items-center gap-2 rounded-lg border px-3 py-3 text-left sm:grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,auto)] hover:border-primary-400 ' +
              (selected === item.id
                ? 'border-primary-400 bg-primary-50'
                : 'border-line bg-surface');
            return onSelect ? (
              <button
                key={item.id}
                className={cls}
                type="button"
                aria-pressed={selected === item.id}
                onClick={() => onSelect(item.id)}
              >
                {details}
              </button>
            ) : (
              <Link key={item.id} className={cls} to={routes.refundCases.detail(item.id)}>
                {details}
              </Link>
            );
          })}
        </div>
      )}
      {!list.isError && <Pager data={list.data} page={page} onPage={(p) => update(state, p)} />}
    </section>
  );
}

function stageFor(state?: RefundState) {
  switch (state) {
    case 'REQUESTED':
      return 3;
    case 'APPROVED':
    case 'EXECUTING':
    case 'UNKNOWN':
      return 4;
    case 'VERIFY_PENDING':
    case 'SETTLED':
    case 'CANCELLED':
      return 5;
    default:
      return 1;
  }
}
function RefundFlow({
  paymentId,
  caseId,
  onSelect,
  paymentMethod,
}: {
  paymentId: string;
  caseId?: string;
  onSelect?: (id: string) => void;
  paymentMethod?: string;
}) {
  const access = useRefundCaseAccess();
  const client = useQueryClient();
  const command = useRefundCommand(access.actor, paymentId);
  const [step, setStep] = useState(1);
  const submitLock = useRef(false);
  const [checking, setChecking] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const [message, setMessage] = useState<{ type: 'success' | 'warning'; text: string }>();
  const [historyPage, setHistoryPage] = useState(0);
  const [recoveryMatches, setRecoveryMatches] = useState(false);
  const focusAfterMutation = useRef<HTMLHeadingElement>(null);
  const eligibility = useQuery({
    queryKey: [...access.key, 'eligibility', paymentId],
    queryFn: ({ signal }) => refundCaseService.eligibility(paymentId, signal),
    enabled: access.canRead && Boolean(paymentId),
    ...baseOptions,
  });
  const detail = useQuery({
    queryKey: [...access.key, 'detail', caseId || ''],
    queryFn: ({ signal }) => refundCaseService.get(caseId!, signal),
    enabled: access.canRead && Boolean(caseId),
    ...baseOptions,
  });
  const history = useQuery({
    queryKey: [...access.key, 'history', caseId || '', historyPage],
    queryFn: ({ signal }) => refundCaseService.history(caseId!, historyPage, signal),
    enabled: access.canRead && Boolean(caseId),
    ...baseOptions,
  });
  const record = detail.isSuccess && detail.data.paymentId === paymentId ? detail.data : undefined;
  const knownEligibility =
    eligibility.isSuccess && eligibility.data.paymentId === paymentId
      ? eligibility.data
      : undefined;
  const denied =
    isRefundCaseDenied(detail.error) ||
    isRefundCaseDenied(history.error) ||
    isRefundCaseDenied(eligibility.error);
  useEffect(() => {
    if (denied) {
      setDialog(undefined);
      void access.refetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [denied]);
  useEffect(() => {
    if (record) setStep(stageFor(record.state));
    setHistoryPage(0);
    // Switch stage on selected case identity, not on every query refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.id, record?.state]);
  useEffect(() => {
    let active = true;
    setRecoveryMatches(false);
    if (caseId && command.marker?.caseHash)
      void command.matchesCase(caseId).then((matched) => {
        if (active) setRecoveryMatches(matched);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, command.marker?.caseHash]);

  const refresh = async () => {
    await access.refetch();
    await client.invalidateQueries({
      queryKey: access.key,
      predicate: (q) => q.queryKey[2] !== 'capabilities',
    });
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.payments.detail(paymentId) }),
      client.invalidateQueries({ queryKey: queryKeys.payments.transactions(paymentId) }),
      client.invalidateQueries({ queryKey: queryKeys.payments.lists() }),
    ]);
  };
  const canCreate = Boolean(
    access.data?.enabled &&
    access.data.canRequest &&
    knownEligibility?.eligible &&
    exactSourceMoney(knownEligibility.remainingAmount) &&
    command.ready &&
    !command.marker &&
    !command.busy,
  );
  const canAction = (action: RefundAction) =>
    Boolean(
      record &&
      exactSourceMoney(record.amount) &&
      (action !== 'verify' ||
        Boolean(
          exactSourceMoney(record.settlementAmount) &&
          record.settlementCurrency &&
          record.settlementAccount &&
          record.settlementReference &&
          record.evidenceRef &&
          verificationChronologyReady(record),
        )) &&
      !detail.isError &&
      command.ready &&
      !command.marker &&
      !command.busy &&
      availableAction(record, access.data, action),
    );
  const openAction = (action: RefundAction) => {
    if (record && canAction(action)) setDialog({ item: record, action, replay: false });
  };
  const doSubmit = async (body: RefundCreate | RefundCommand) => {
    if (!dialog || command.busy || submitLock.current) return false;
    submitLock.current = true;
    setChecking(true);
    try {
      const snapshot = dialog;
      const caps = await access.refetch();
      const required =
        snapshot.action === 'create' ? 'canRequest' : permissionForAction[snapshot.action];
      if (caps.isError || !caps.data?.enabled || !caps.data.canRead || !caps.data[required]) {
        setMessage({
          type: 'warning',
          text: 'Không còn quyền thực hiện yêu cầu hoặc tính năng đang tắt.',
        });
        setDialog(undefined);
        return false;
      }
      if (!snapshot.replay) {
        if (snapshot.action === 'create') {
          const latest = await eligibility.refetch();
          if (!latest.data?.eligible || latest.isError || latest.data.paymentId !== paymentId) {
            setMessage({
              type: 'warning',
              text: 'Giao dịch gốc không còn đủ điều kiện. Hãy đối chiếu lại.',
            });
            setDialog(undefined);
            return false;
          }
        } else {
          const latest = await detail.refetch();
          if (
            latest.isError ||
            !latest.data ||
            latest.data.id !== snapshot.item?.id ||
            latest.data.writeVersion !== snapshot.item?.writeVersion ||
            !availableAction(latest.data, caps.data, snapshot.action) ||
            (snapshot.action === 'verify' && !verificationChronologyReady(latest.data))
          ) {
            setMessage({
              type: 'warning',
              text: 'Yêu cầu đã thay đổi hoặc không còn quyền. Hãy tải lại trước khi thao tác.',
            });
            setDialog(undefined);
            return false;
          }
        }
      } else {
        // Explicit, user-triggered replay only after current reads; original revision is retained.
        const latest =
          snapshot.action === 'create' ? await eligibility.refetch() : await detail.refetch();
        if (latest.isError) {
          setMessage({
            type: 'warning',
            text: 'Không đọc lại được dữ liệu nguồn. Chưa gửi lại lệnh.',
          });
          setDialog(undefined);
          return false;
        }
      }
      const intent =
        snapshot.action === 'create'
          ? { action: 'create' as const, body: body as RefundCreate }
          : { action: snapshot.action, caseId: snapshot.item!.id, body: body as RefundCommand };
      const result = await command.submit(intent, snapshot.replay);
      if (result.result === 'success') {
        setMessage({
          type: 'success',
          text: 'Đã nhận biên nhận từ hệ thống. Đang đọc lại trạng thái hiện tại.',
        });
        setDialog(undefined);
        onSelect?.(result.receipt.id);
        setStep(stageFor(result.receipt.state));
        // Never use a replay receipt's historical state or allowedActions to authorize the next write.
        await refresh();
        focusAfterMutation.current?.focus();
        return true;
      }
      setMessage({ type: 'warning', text: result.message });
      setDialog(undefined);
      await refresh(); // GET/read-back only.
      focusAfterMutation.current?.focus();
      return false;
    } finally {
      submitLock.current = false;
      setChecking(false);
    }
  };
  if (!access.canRead) return null;
  const recoveryAction = command.marker?.action;
  const canRecover = Boolean(
    command.marker &&
    command.ready &&
    !command.busy &&
    access.data?.enabled &&
    (recoveryAction === 'create'
      ? access.data?.canRequest && knownEligibility
      : recoveryAction &&
        record &&
        recoveryMatches &&
        access.data?.[permissionForAction[recoveryAction]]),
  );
  const actionsForStep =
    step === 3
      ? (['approve', 'reject', 'cancel'] as const)
      : step === 4
        ? (['begin', 'submit-evidence', 'mark-unknown', 'cancel'] as const)
        : step === 5
          ? (['verify', 'release'] as const)
          : [];
  return (
    <section className={panel} aria-labelledby="refund-flow-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            ref={focusAfterMutation}
            tabIndex={-1}
            id="refund-flow-heading"
            className="font-semibold focus-visible:outline-none"
          >
            Hoàn tiền ngoài quy trình đổi trả
          </h2>
          <p className="text-sm text-muted">
            Quy trình ghi nhận thủ công · không gọi nhà cung cấp.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void refresh()}
          leftIcon={<RefreshCw className="size-4" />}
        >
          Đọc lại dữ liệu
        </Button>
      </div>
      {!access.data?.enabled && (
        <p role="status" className="rounded-lg bg-canvas p-3 text-sm text-muted">
          Tính năng đang tắt. Chỉ đọc yêu cầu và lịch sử; mọi thao tác ghi bị khóa.
        </p>
      )}
      {denied && (
        <ErrorCard
          message="Không còn quyền đọc dữ liệu hoàn tiền hoặc không tìm thấy bản ghi."
          onRetry={() => void refresh()}
        />
      )}
      {command.marker && (
        <div
          role="status"
          className="space-y-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900"
        >
          <p>
            Chưa xác định kết quả lệnh trước. Không tạo lệnh mới. Đọc lại dữ liệu hoặc phục hồi cùng
            khóa và nội dung gốc.
          </p>
          {canRecover && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setDialog({
                  action: recoveryAction!,
                  item: recoveryAction === 'create' ? undefined : record,
                  replay: true,
                })
              }
            >
              Phục hồi cùng lệnh
            </Button>
          )}
          {!canRecover && (
            <p>
              Chọn lại đúng yêu cầu và quyền thực hiện ban đầu để phục hồi. Không tự giải phóng hạn
              mức.
            </p>
          )}
        </div>
      )}
      {command.blocked && (
        <p role="alert" className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
          Không thể lưu khóa phục hồi an toàn; khóa mọi lệnh ghi.
        </p>
      )}
      {message && (
        <p
          role="status"
          className={
            'rounded-lg p-3 text-sm ' +
            (message.type === 'success'
              ? 'bg-success-50 text-success-800'
              : 'bg-warning-50 text-warning-900')
          }
        >
          {message.text}
        </p>
      )}
      <nav
        aria-label="Bước hoàn tiền ngoài quy trình đổi trả"
        className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 xl:grid-cols-5"
      >
        {steps.map((label, index) => (
          <button
            key={label}
            type="button"
            aria-current={step === index + 1 ? 'step' : undefined}
            className={
              'min-w-0 rounded-md border px-2.5 py-2 text-sm font-medium text-left break-words ' +
              (step === index + 1
                ? 'border-primary-400 bg-primary-50 text-primary-800'
                : 'border-line bg-surface')
            }
            onClick={() => setStep(index + 1)}
          >
            {index + 1}. {label}
          </button>
        ))}
      </nav>
      <div data-frame={'REF-10' + step} className="min-w-0 space-y-4">
        {eligibility.isPending && (
          <p role="status" className="text-sm">
            Đang tra nguồn thanh toán và hạn mức…
          </p>
        )}
        {eligibility.isError && !denied && (
          <ErrorCard
            message="Không đọc được điều kiện hoàn; không thể ghi mới."
            onRetry={() => void eligibility.refetch()}
          />
        )}
        {caseId && detail.isPending && (
          <p role="status" className="text-sm">
            Đang tải yêu cầu…
          </p>
        )}
        {caseId && detail.isError && !denied && (
          <ErrorCard message="Không tải được yêu cầu hoàn." onRetry={() => void detail.refetch()} />
        )}
        {!denied && step <= 2 && knownEligibility && (
          <>
            <KeyValues
              rows={[
                ['Đơn', knownEligibility.orderCode],
                ['Thanh toán', knownEligibility.paymentCode],
                [
                  'Nguồn xác nhận khoản thu',
                  knownEligibility.collectionEvidenceId
                    ? 'Có bản ghi xác nhận'
                    : 'Chưa có bằng chứng',
                ],
                [
                  'Số tiền thanh toán',
                  refundMoney(knownEligibility.amount, knownEligibility.currency),
                ],
                [
                  'Đã hoàn',
                  refundMoney(knownEligibility.refundedAmount, knownEligibility.currency),
                ],
                [
                  'Đang giữ / xử lý',
                  refundMoney(knownEligibility.heldAmount, knownEligibility.currency),
                ],
                [
                  'Tối đa còn hoàn (hệ thống)',
                  refundMoney(knownEligibility.remainingAmount, knownEligibility.currency),
                ],
                ['Tiền tệ đối soát gốc', knownEligibility.settlementCurrency || 'Chưa có dữ liệu'],
              ]}
            />
            {!knownEligibility.eligible && (
              <p role="status" className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
                Khoản thanh toán chưa đủ điều kiện hoàn.{' '}
                {knownEligibility.reason === 'NO_REMAINING'
                  ? 'Không còn hạn mức.'
                  : knownEligibility.reason === 'COLLECTION_EVIDENCE_REQUIRED'
                    ? 'Thiếu bằng chứng khoản thu.'
                    : knownEligibility.reason === 'CURRENCY_EVIDENCE_REQUIRED'
                      ? 'Thiếu bằng chứng tiền tệ hoặc tỷ giá gốc. Không tự quy đổi.'
                      : ''}
                {paymentMethod === 'COD' &&
                  ' COD chưa thu xử lý theo luồng hủy đơn, không hoàn tiền.'}
              </p>
            )}
            {step === 1 ? (
              <Button disabled={!canCreate} onClick={() => setStep(2)}>
                Tiếp tục tạo yêu cầu
              </Button>
            ) : (
              <Button
                disabled={!canCreate}
                onClick={() => setDialog({ action: 'create', replay: false })}
              >
                Mở biểu mẫu đề nghị
              </Button>
            )}
          </>
        )}
        {!denied &&
          step >= 3 &&
          (!record ? (
            <p className="rounded-lg bg-canvas p-3 text-sm text-muted">
              Chọn một yêu cầu đã tạo để tra cứu, duyệt và đối soát.
            </p>
          ) : (
            <>
              <KeyValues
                rows={[
                  ['Khoản hoàn', record.refundCode],
                  ['Trạng thái yêu cầu', <StateBadge state={record.state} />],
                  ['Số tiền đề nghị', refundMoney(record.amount, record.currency)],
                  ['Tình huống', reasonLabels[record.reasonCategory] || 'Chưa xác định'],
                  ['Lý do', record.reason],
                  ['Người đề nghị (ID)', record.makerId],
                  ['Người duyệt (ID)', record.checkerId],
                  ['Người thực thi (ID)', record.executorId],
                  ['Người xác minh (ID)', record.verifierId],
                  ...(step >= 4
                    ? ([
                        ['Tiền tệ đối soát', record.settlementCurrency],
                        [
                          'Số tiền từ chứng từ',
                          refundMoney(record.settlementAmount, record.settlementCurrency),
                        ],
                        // Backend returns only approved alias and redacted document identifiers.
                        ['Bí danh tài khoản đối soát', record.settlementAccount],
                        ['Tham chiếu khoản hoàn', record.settlementReference],
                        ['Mã chứng từ đã lược bỏ', record.evidenceRef],
                        ['Nguồn chứng từ', evidenceSourceLabel(record.evidenceSource)],
                        [
                          'Thời điểm hoàn thực tế (múi giờ chứng từ)',
                          evidenceTime(record.actualTransferAt),
                        ],
                        ['Thời điểm ghi nhận chứng từ', evidenceTime(record.evidenceRecordedAt)],
                        ['Thời điểm xác minh', evidenceTime(record.verifiedAt)],
                        ['Phiên bản chứng từ', record.evidenceRevision],
                      ] as [string, React.ReactNode][])
                    : []),
                  ...(step === 5
                    ? ([
                        [
                          'Thời điểm hệ thống ghi nhận bằng chứng thu tiền',
                          evidenceTime(record.collectionObservedAt),
                        ],
                        [
                          'Thời điểm phê duyệt do hệ thống ghi nhận',
                          evidenceTime(record.approvedAt),
                        ],
                      ] as [string, React.ReactNode][])
                    : []),
                ]}
              />
              {record.state === 'UNKNOWN' && (
                <p role="status" className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
                  Kết quả chưa xác định. Hạn mức vẫn được giữ; không gửi lệnh hoàn mới hoặc giải
                  phóng nếu chưa xác minh.
                </p>
              )}
              {step === 3 && (
                <p className="text-sm text-muted">
                  Người đề nghị không được tự duyệt. Có thể là người thực thi nếu được cấp quyền
                  riêng. Hành động hợp lệ do hệ thống cung cấp.
                </p>
              )}
              {step === 4 && (
                <p className="text-sm text-muted">
                  Thực hiện thủ công ngoài hệ thống; chỉ ghi nhận tiến trình và chứng từ, không có
                  thao tác chuyển tiền tại đây.
                </p>
              )}
              {step === 5 &&
                record.state === 'VERIFY_PENDING' &&
                !verificationChronologyReady(record) && (
                  <p
                    role="status"
                    className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900"
                  >
                    {chronologyBlockedMessage(record)} Chứng từ và hạn mức vẫn được giữ nguyên.
                    Không sửa thời điểm hoặc giải phóng hạn mức để thay thế xác minh.
                  </p>
                )}
              {step === 5 && (
                <p className="text-sm text-muted">
                  Người thực thi không được tự xác minh. Người duyệt có thể đối soát nếu được cấp
                  quyền xác minh riêng. Đối chiếu chứng từ gốc theo trình tự thu tiền, phê duyệt,
                  hoàn tiền. Không xác nhận từ trạng thái mô phỏng.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {actionsForStep
                  .filter((a) => canAction(a))
                  .map((action) => (
                    <Button
                      key={action}
                      type="button"
                      variant={
                        action === 'reject' || action === 'cancel' || action === 'release'
                          ? 'secondary'
                          : 'primary'
                      }
                      onClick={() => openAction(action)}
                    >
                      {actionLabels[action]}
                    </Button>
                  ))}
              </div>
              {!actionsForStep.some(canAction) && (
                <p className="text-xs text-muted">Không có thao tác được phép tại bước này.</p>
              )}
              {step === 5 && (
                <section
                  className="min-w-0 space-y-3 rounded-lg border border-line p-3"
                  aria-label="Lịch sử đối soát"
                >
                  <h3 className="font-semibold">Lịch sử đối soát và quyết định</h3>
                  {history.isPending ? (
                    <p role="status" className="text-sm">
                      Đang tải lịch sử…
                    </p>
                  ) : history.isError ? (
                    <ErrorCard
                      message="Không đọc được lịch sử."
                      onRetry={() => void history.refetch()}
                    />
                  ) : history.data?.items.length ? (
                    <ol className="space-y-2">
                      {history.data.items.map((h) => (
                        <li
                          key={String(h.revision)}
                          className="min-w-0 rounded-md border border-line p-3 text-sm space-y-1"
                        >
                          <p className="font-semibold">
                            {h.action === 'create'
                              ? 'Gửi yêu cầu'
                              : actionLabels[h.action as RefundAction] || 'Cập nhật yêu cầu'}{' '}
                            · {stateLabels[h.afterState] || 'Chưa xác định'}
                          </p>
                          <p className="text-xs text-muted break-words [overflow-wrap:anywhere]">
                            {formatDateTime(h.createdAt)} · Người thực hiện (ID): {h.actorId}
                          </p>
                          <p className="break-words [overflow-wrap:anywhere]">{h.reason}</p>
                          {(h.collectionObservedAt || h.approvedAt || h.evidenceSource) && (
                            <KeyValues
                              rows={[
                                [
                                  'Thời điểm hệ thống ghi nhận bằng chứng thu tiền',
                                  evidenceTime(h.collectionObservedAt),
                                ],
                                [
                                  'Thời điểm phê duyệt do hệ thống ghi nhận',
                                  evidenceTime(h.approvedAt),
                                ],
                                ['Nguồn chứng từ', evidenceSourceLabel(h.evidenceSource)],
                                [
                                  'Thời điểm hoàn thực tế (múi giờ chứng từ)',
                                  evidenceTime(h.actualTransferAt),
                                ],
                                ['Thời điểm ghi nhận chứng từ', evidenceTime(h.evidenceRecordedAt)],
                                ['Thời điểm xác minh', evidenceTime(h.verifiedAt)],
                                ['Phiên bản chứng từ', h.evidenceRevision],
                                ...(h.confirmedCollectionBeforeTransfer === true
                                  ? [
                                      [
                                        'Đã đối chiếu chứng từ về trình tự thu tiền, phê duyệt, hoàn tiền',
                                        'Đã xác nhận',
                                      ] as [string, React.ReactNode],
                                    ]
                                  : []),
                              ]}
                            />
                          )}
                          {h.beforeState && (
                            <p className="text-xs text-muted">
                              {stateLabels[h.beforeState]} → {stateLabels[h.afterState]}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted">Chưa có sự kiện đối soát.</p>
                  )}
                  {!history.isError && (
                    <Pager data={history.data} page={historyPage} onPage={setHistoryPage} />
                  )}
                </section>
              )}
            </>
          ))}
      </div>
      {dialog && !denied && (
        <RefundCommandDialog
          key={dialog.action + String(dialog.replay)}
          action={dialog.action}
          item={dialog.item}
          eligibility={knownEligibility}
          paymentId={paymentId}
          replay={dialog.replay}
          saved={command.saved}
          busy={command.busy || checking}
          onClose={() => setDialog(undefined)}
          onSubmit={doSubmit}
        />
      )}
    </section>
  );
}

export function RefundCasesPanel({
  paymentId,
  paymentMethod,
}: {
  paymentId: string;
  paymentMethod: string;
}) {
  const access = useRefundCaseAccess();
  const [open, setOpen] = useState(false);
  const [caseId, setCaseId] = useState<string>();
  const flow = useRef<HTMLDivElement>(null);
  if (!access.canRead) return null;
  return (
    <div className="min-w-0 space-y-4">
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Ẩn hoàn tiền ngoài quy trình đổi trả' : 'Xem hoàn tiền ngoài quy trình đổi trả'}
      </Button>
      {open && (
        <>
          <div ref={flow} tabIndex={-1}>
            <RefundFlow
              paymentId={paymentId}
              caseId={caseId}
              onSelect={setCaseId}
              paymentMethod={paymentMethod}
            />
          </div>
          <RefundCasesList
            paymentId={paymentId}
            selected={caseId}
            onSelect={(value) => {
              setCaseId(value);
              flow.current?.scrollIntoView({ block: 'start' });
              flow.current?.focus({ preventScroll: true });
            }}
          />
        </>
      )}
    </div>
  );
}
export function RefundCasesPage() {
  const { id } = useParams<{ id: string }>();
  const [lookupId, setLookupId] = useState('');
  const [selectedPayment, setSelectedPayment] = useState('');
  const [lookupCase, setLookupCase] = useState<string>();
  const [lookupError, setLookupError] = useState('');
  const access = useRefundCaseAccess();
  const detail = useQuery({
    queryKey: [...access.key, 'detail', id || ''],
    queryFn: ({ signal }) => refundCaseService.get(id!, signal),
    enabled: access.canRead && Boolean(id),
    ...baseOptions,
  });
  useBreadcrumbLabel(
    id ? routes.refundCases.detail(id) : routes.refundCases.list,
    id ? detail.data?.refundCode || 'Chi tiết yêu cầu hoàn' : 'Hoàn tiền ngoài quy trình đổi trả',
  );
  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 px-4 py-5 sm:px-6">
        <PageHeader
          title={
            id ? detail.data?.refundCode || 'Chi tiết yêu cầu hoàn' : 'Hoàn tiền ngoài quy trình đổi trả'
          }
          description="Các yêu cầu hoàn có thẩm quyền, chứng từ và lịch sử đối soát."
        />
        {!id ? (
          <>
            <p className="rounded-lg border border-line bg-surface p-3 text-sm">
              <FileCheck className="inline size-4 mr-2" aria-hidden />
              Tạo yêu cầu mới từ bản ghi thanh toán đã xác nhận.{' '}
              <Link
                className="font-semibold text-primary-700 hover:underline"
                to={routes.payments.list}
              >
                Tra cứu thanh toán
              </Link>
            </p>
            <form
              className={panel}
              onSubmit={(event) => {
                event.preventDefault();
                const value = lookupId.trim();
                if (
                  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
                ) {
                  setLookupError('Nhập đúng Mã thanh toán (UUID), không phải mã hiển thị.');
                  return;
                }
                setLookupError('');
                setSelectedPayment(value);
                setLookupCase(undefined);
              }}
            >
              <h2 className="font-semibold">Tra cứu giao dịch theo Mã thanh toán</h2>
              <p className="text-sm text-muted">
                Dùng mã từ bản ghi bạn được phép truy cập. Hệ thống kiểm tra quyền và hạn mức của khoản thanh toán.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className="min-w-0 flex-1 text-sm font-medium space-y-1">
                  Mã thanh toán
                  <Input
                    value={lookupId}
                    onChange={(e) => setLookupId(e.target.value)}
                    autoComplete="off"
                    required
                    placeholder="UUMã thanh toán"
                  />
                </label>
                <Button type="submit" variant="secondary">
                  Tra giao dịch
                </Button>
              </div>
              {lookupError && (
                <p role="alert" className="text-sm text-danger-700">
                  {lookupError}
                </p>
              )}
            </form>
            {selectedPayment ? (
              <div key={selectedPayment} className="space-y-4">
                <RefundCasesList
                  paymentId={selectedPayment}
                  selected={lookupCase}
                  onSelect={setLookupCase}
                />
                <RefundFlow
                  paymentId={selectedPayment}
                  caseId={lookupCase}
                  onSelect={setLookupCase}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSelectedPayment('');
                    setLookupCase(undefined);
                  }}
                >
                  Về tất cả yêu cầu
                </Button>
              </div>
            ) : (
              <RefundCasesList />
            )}
          </>
        ) : (
          <>
            <Link
              to={routes.refundCases.list}
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700"
            >
              <ArrowLeft className="size-4" /> Về yêu cầu hoàn
            </Link>
            {detail.isPending ? (
              <p role="status">Đang tải yêu cầu…</p>
            ) : detail.isError ? (
              <ErrorCard
                message="Không có quyền hoặc không tải được yêu cầu hoàn."
                onRetry={() => void detail.refetch()}
              />
            ) : (
              detail.data && (
                <RefundFlow
                  key={detail.data.paymentId + ':' + id}
                  paymentId={detail.data.paymentId}
                  caseId={id}
                />
              )
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
