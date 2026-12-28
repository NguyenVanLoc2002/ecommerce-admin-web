import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Outlet, useParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout/useBreadcrumbLabel';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError, type PaginatedResponse } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import {
  exceptionService,
  type Action,
  type Command,
  type ExceptionFilters,
  type ExceptionTask,
  type SourceFamily,
  type SourceState,
  type TaskState,
  type TaskSnapshot,
} from './exceptionService';
import { isExceptionDenied, useExceptionAccess } from './useExceptionAccess';

const familyLabel: Record<SourceFamily, string> = {
  BOOKING_UNKNOWN: 'Chưa xác định kết quả đặt vận đơn',
  CANCELLATION_UNKNOWN: 'Hủy đang chờ hãng',
  DELIVERY_FAILED: 'Giao thất bại',
  SHIPMENT_RETURNED: 'Hàng hoàn',
};
const taskLabel: Record<TaskState, string> = {
  OPEN: 'Cần xử lý',
  IN_PROGRESS: 'Đang xử lý',
  HANDOFF: 'Đã bàn giao',
  RESOLVED: 'Đã đóng tác vụ',
};
const sourceLabel: Record<SourceState, string> = {
  UNKNOWN: 'Chưa xác định',
  PENDING: 'Đang chờ xác nhận',
  SUCCEEDED: 'Đặt vận đơn thành công',
  CONFIRMED: 'Đã xác nhận hủy',
  REJECTED: 'Từ chối hủy',
  FAILED: 'Giao thất bại',
  RETURNED: 'Hàng hoàn',
};
const actionLabel: Record<Action, string> = {
  assign: 'Phân công',
  start: 'Bắt đầu xử lý',
  handoff: 'Bàn giao',
  reopen: 'Tiếp tục xử lý',
  close: 'Đóng tác vụ',
};
const historyLabel: Record<string, string> = {
  ASSIGN: 'Phân công',
  START: 'Bắt đầu xử lý',
  HANDOFF: 'Bàn giao',
  REOPEN: 'Tiếp tục xử lý',
  CLOSE: 'Đóng tác vụ',
  SOURCE_UPDATE: 'Cập nhật nguồn',
  SOURCE_OPENED: 'Ghi nhận ngoại lệ',
  SOURCE_STATUS_CHANGED: 'Cập nhật trạng thái nguồn',
  CREATE: 'Phát sinh ngoại lệ',
};
const panel = 'min-w-0 rounded-xl border border-line bg-surface';
const field = 'min-w-0 w-full rounded-lg border border-line bg-surface px-2.5 py-2 text-sm';
const head = 'border-b border-line px-4 py-3 text-sm font-semibold';
const cell = 'px-3 py-3 align-top break-words';
const linkClass = 'font-semibold text-primary-700 hover:underline break-all';
const wordLinkClass = 'font-semibold text-primary-700 hover:underline whitespace-normal break-normal [overflow-wrap:anywhere]';
const baseOptions = { retry: false, refetchOnWindowFocus: true, refetchInterval: 15000 } as const;
const textOrDash = (value?: string | null) => value || '—';

export function ExceptionGuard() {
  const access = useExceptionAccess();
  if (access.isPending || (access.isFetching && !access.isFetchedAfterMount))
    return (
      <p role="status" className="p-4">
        Đang kiểm tra quyền ngoại lệ vận đơn…
      </p>
    );
  if (access.isError)
    return (
      <ErrorCard
        message="Không thể xác minh quyền ngoại lệ vận đơn."
        onRetry={() => void access.refetch()}
      />
    );
  if (!access.canRead) return <Navigate to="/403" replace />;
  return <Outlet />;
}
function AccessError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorCard
      message={
        isExceptionDenied(error)
          ? 'Không có quyền truy cập hoặc không tìm thấy ngoại lệ.'
          : 'Không thể tải dữ liệu ngoại lệ. Hãy thử lại.'
      }
      onRetry={retry}
    />
  );
}
function Status({ task }: { task: ExceptionTask }) {
  return (
    <span
      className={`inline-block rounded-md px-2 py-1 text-xs font-medium ${task.taskState === 'RESOLVED' ? 'bg-success-50 text-success-700' : 'bg-canvas text-ink'}`}
    >
      {taskLabel[task.taskState]}
    </span>
  );
}
function WarehouseNames({ task }: { task: ExceptionTask }) {
  if (task.scopeStatus !== 'COMPLETE') return <span>Chưa xác định</span>;
  return (
    <span className="break-all">
      {task.warehouses.map((w) => w.name || w.id).join(', ') || 'Chưa xác định'}
    </span>
  );
}
function Pager<T>({
  page,
  onPage,
  data,
  size,
  onSize,
}: {
  page: number;
  onPage: (page: number) => void;
  data?: PaginatedResponse<T>;
  size?: number;
  onSize?: (size: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-3 text-xs text-muted">
      <span>{data ? `${data.totalItems} kết quả` : '—'}</span>
      <div className="flex flex-wrap items-center gap-2">
        {onSize && (
          <label className="flex items-center gap-2">
            Số dòng{' '}
            <select
              className="rounded border border-line p-1"
              value={size}
              onChange={(e) => onSize(Number(e.target.value))}
            >
              {[10, 20, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <span>
          Trang {page + 1}
          {data && ` / ${Math.max(1, data.totalPages)}`}
        </span>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          Trước
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!data?.hasNext}
          onClick={() => onPage(page + 1)}
        >
          Sau
        </Button>
      </div>
    </div>
  );
}
function FilterSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  disabledText = 'Chưa cấu hình',
}: {
  label: string;
  value: string;
  options: { id: string; name: string }[];
  onChange: (id: string) => void;
  disabled?: boolean;
  disabledText?: string;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-xs font-semibold">
      <span>{label}</span>
      <select
        className={field}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{disabled ? disabledText : 'Tất cả'}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}
// A disabled native select clips its sole option at narrow desktop widths.
// These two queue-only, unconfigured filters are non-interactive, so render
// their complete status as a wrapping disabled control without a menu arrow.
function UnconfiguredQueueFilter({ label, status }: { label: string; status: string }) {
  return (
    <div className="block min-w-0 space-y-1 text-xs font-semibold">
      <span>{label}</span>
      <button
        type="button"
        disabled
        aria-label={`${label}: ${status}`}
        className="block min-h-[38px] w-full min-w-0 cursor-not-allowed rounded-lg border border-line bg-surface px-2 py-2 text-left text-xs font-medium leading-5 text-muted whitespace-normal break-normal"
      >
        {status}
      </button>
    </div>
  );
}
const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([id, name]) => ({ id, name }));
function OptionsPager({
  page,
  hasNext,
  onPage,
  label,
}: {
  page: number;
  hasNext?: boolean;
  onPage: (p: number) => void;
  label: string;
}) {
  if (!page && !hasNext) return null;
  return (
    <div className="flex gap-1">
      <button
        className="text-primary-700 disabled:text-muted"
        disabled={!page}
        onClick={() => onPage(page - 1)}
        aria-label={`${label} trước`}
      >
        ‹
      </button>
      <button
        className="text-primary-700 disabled:text-muted"
        disabled={!hasNext}
        onClick={() => onPage(page + 1)}
        aria-label={`${label} sau`}
      >
        ›
      </button>
    </div>
  );
}
function Queue({ keyPrefix }: { keyPrefix: string[] }) {
  const [filters, setFilters] = useState<ExceptionFilters>({});
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [accessDenied, setAccessDenied] = useState(false);
  const [warehousePage, setWarehousePage] = useState(0);
  const [staffPage, setStaffPage] = useState(0);
  const list = useQuery({
    ...baseOptions,
    queryKey: [...keyPrefix, 'list', page, size, filters],
    queryFn: () => exceptionService.list(page, size, filters),
  });
  const warehouses = useQuery({
    ...baseOptions,
    queryKey: [...keyPrefix, 'warehouses', warehousePage],
    queryFn: () => exceptionService.warehouses(warehousePage),
  });
  const staff = useQuery({
    ...baseOptions,
    queryKey: [...keyPrefix, 'filter-assignees', staffPage],
    queryFn: () => exceptionService.filterAssignees(staffPage),
  });
  const accessError = list.error || warehouses.error || staff.error;
  const client = useQueryClient();
  const denied = accessDenied || isExceptionDenied(accessError);
  const loading = [warehouses, staff].some(
    (q) => q.isPending || (q.isFetching && !q.isFetchedAfterMount),
  );
  const listLoading = list.isPending || (list.isFetching && !list.isFetchedAfterMount);
  useEffect(() => {
    if (denied) {
      setAccessDenied(true);
      client.removeQueries({
        queryKey: keyPrefix,
        predicate: (q) => q.queryKey[2] !== 'capabilities',
      });
    }
  }, [denied, client, keyPrefix]);
  function change<K extends keyof ExceptionFilters>(key: K, value: ExceptionFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value || undefined }));
    setPage(0);
  }
  return (
    <div className="space-y-4">
      <PageHeader
        title="Vận đơn cần xử lý"
        actions={
          <Link className={linkClass} to={routes.shippingExceptions.sla}>
            Cấu hình thời hạn xử lý (SLA)
          </Link>
        }
      />
      <p className="rounded-lg border border-primary-200 bg-primary-50 p-3 text-sm text-primary-700">
        Hàng đợi hỗ trợ xử lý ngoại lệ đã xác minh. Đóng hoặc bàn giao tác vụ không thay đổi đơn
        hàng, thanh toán, tồn kho hay vận đơn. Chưa theo dõi quá hạn ETA, đồng bộ, lệch phí/COD và
        kết quả booking thất bại cuối cùng khi chưa xác minh nguồn.
      </p>
      {denied ? (
        <ErrorCard
          message="Quyền truy cập đã thay đổi. Hãy tải lại trang."
          onRetry={() => window.location.reload()}
        />
      ) : accessError ? (
        <AccessError
          error={accessError}
          retry={() => void Promise.all([list.refetch(), warehouses.refetch(), staff.refetch()])}
        />
      ) : loading ? (
        <p role="status">Đang tải hàng đợi…</p>
      ) : (
        <section className={panel}>
          <h2 className={head}>Hàng đợi ngoại lệ</h2>
          <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
            <FilterSelect
              label="Loại ngoại lệ"
              value={filters.sourceFamily || ''}
              options={options(familyLabel)}
              onChange={(v) => change('sourceFamily', v as SourceFamily)}
            />
            <div>
              <FilterSelect
                label="Kho"
                value={filters.warehouseId || ''}
                options={
                  warehouses.data?.items.map((w) => ({ id: w.id, name: w.name || w.id })) || []
                }
                onChange={(v) => change('warehouseId', v)}
              />
              <OptionsPager
                page={warehousePage}
                hasNext={warehouses.data?.hasNext}
                onPage={(p) => {
                  setWarehousePage(p);
                  change('warehouseId', undefined);
                }}
                label="Kho"
              />
            </div>
            <div>
              <FilterSelect
                label="Người phụ trách"
                value={filters.assigneeId || ''}
                options={
                  staff.data?.items.map((a) => ({ id: a.id, name: a.displayName || a.id })) || []
                }
                onChange={(v) => change('assigneeId', v)}
              />
              <OptionsPager
                page={staffPage}
                hasNext={staff.data?.hasNext}
                onPage={(p) => {
                  setStaffPage(p);
                  change('assigneeId', undefined);
                }}
                label="Nhân viên"
              />
            </div>
            <UnconfiguredQueueFilter label="Ưu tiên" status="Chưa phân loại" />
            <FilterSelect
              label="Tiến độ"
              value={filters.taskState || ''}
              options={options(taskLabel)}
              onChange={(v) => change('taskState', v as TaskState)}
            />
            <UnconfiguredQueueFilter label="Hạn xử lý" status="Chưa cấu hình" />
            <Button
              variant="secondary"
              type="button"
              className="self-end"
              onClick={() => {
                setFilters({});
                setPage(0);
                setWarehousePage(0);
                setStaffPage(0);
              }}
            >
              Đặt lại
            </Button>
            <FilterSelect
              label="Trạng thái nguồn"
              value={filters.sourceState || ''}
              options={options(sourceLabel)}
              onChange={(v) => change('sourceState', v as SourceState)}
            />
          </div>
          {listLoading ? (
            <p role="status" className="p-5">
              Đang tải hàng đợi…
            </p>
          ) : !list.data?.items.length ? (
            <p className="p-8 text-center text-muted">Không có ngoại lệ phù hợp với bộ lọc.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[58rem] table-fixed text-left text-sm">
                <colgroup>
                  {[19, 14, 15, 9, 10, 11, 8, 7, 7].map((width, index) => (
                    <col key={index} style={{ width: `${width}%` }} />
                  ))}
                </colgroup>
                <thead className="bg-canvas text-xs text-muted">
                  <tr>
                    {[
                      'Ngoại lệ',
                      'Đơn / Vận đơn',
                      'Hãng / Kho',
                      'Ưu tiên',
                      'Phụ trách',
                      'Ghi nhận',
                      'Hạn xử lý',
                      'Tiến độ',
                      'Thao tác',
                    ].map((label) => (
                      <th key={label} className="px-3 py-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.data.items.map((t) => (
                    <tr key={t.id}>
                      <td className={cell}>
                        <Link to={routes.shippingExceptions.detail(t.id)} className={wordLinkClass}>
                          {familyLabel[t.sourceFamily]}
                        </Link>
                        <p className="text-xs text-muted">{sourceLabel[t.sourceState]}</p>
                      </td>
                      <td className={cell}>
                        {t.orderCode || t.orderId}
                        <p className="text-xs text-muted">
                          {t.shipmentCode || t.shipmentId || 'Chưa có vận đơn'}
                        </p>
                      </td>
                      <td className={cell}>
                        {textOrDash(t.carrier)}
                        <p className="text-xs text-muted">
                          <WarehouseNames task={t} />
                        </p>
                      </td>
                      <td className={cell}>Chưa phân loại</td>
                      <td className={cell}>{t.assigneeName || t.assigneeId || 'Chưa phân công'}</td>
                      <td className={cell}>{formatDateTime(t.createdAt)}</td>
                      <td className={cell}>Chưa cấu hình</td>
                      <td className={cell}>
                        <Status task={t} />
                      </td>
                      <td className={cell}>
                        <Link className={wordLinkClass} to={routes.shippingExceptions.detail(t.id)}>
                          Xem chi tiết
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager
            page={page}
            onPage={setPage}
            data={listLoading ? undefined : list.data}
            size={size}
            onSize={(s) => {
              setSize(s);
              setPage(0);
            }}
          />
        </section>
      )}
    </div>
  );
}
function DetailFields({
  entries,
  single = false,
}: {
  entries: [string, React.ReactNode][];
  single?: boolean;
}) {
  return (
    <dl className={`grid gap-4 p-4 ${single ? '' : 'sm:grid-cols-2'}`}>
      {entries.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function snapshotText(s?: TaskSnapshot) {
  return !s
    ? '—'
    : [
        s.taskState && taskLabel[s.taskState],
        s.sourceState && sourceLabel[s.sourceState],
        s.assigneeId,
        s.writeVersion !== undefined && `Phiên bản ${s.writeVersion}`,
      ]
        .filter(Boolean)
        .join(' · ') || '—';
}
function availableActions(t: ExceptionTask): Action[] {
  if (t.taskState === 'RESOLVED') return [];
  const choices: Action[] = [];
  if (t.canManage) {
    choices.push('assign');
    if (t.taskState === 'OPEN') choices.push('start');
    if (t.taskState === 'HANDOFF' && t.canReopen === true) choices.push('reopen');
  }
  if (t.canClose) {
    if (!t.sourceResolved && t.taskState !== 'HANDOFF') choices.push('handoff');
    if (t.sourceResolved) choices.push('close');
  }
  return choices;
}
function UpdateDialog({
  task,
  onClose,
  onSaved,
  onDenied,
}: {
  task: ExceptionTask;
  onClose: () => void;
  onSaved: () => void;
  onDenied: () => void;
}) {
  const choices = availableActions(task);
  const [action, setAction] = useState<Action>(choices[0] || 'assign');
  const [reason, setReason] = useState('');
  const [assignee, setAssignee] = useState(task.assigneeId || '');
  const [candidatePage, setCandidatePage] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState<{ action: Action; command: Command }>();
  const [checked, setChecked] = useState(false);
  const lock = useRef(false);
  const access = useExceptionAccess();
  const candidates = useQuery({
    ...baseOptions,
    queryKey: [...access.key, 'candidates', task.id, candidatePage],
    queryFn: () => exceptionService.assignees(task.id, candidatePage),
    enabled: action === 'assign' && task.canManage,
  });
  useEffect(() => {
    if (isExceptionDenied(candidates.error)) onDenied();
  }, [candidates.error, onDenied]);
  async function send(intent: { action: Action; command: Command }, retry = false) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError('');
    let dispatched = false;
    try {
      const freshAccess = await exceptionService.capabilities();
      if (!freshAccess.canRead) {
        onDenied();
        return;
      }
      const fresh = await exceptionService.get(task.id);
      if (
        !retry &&
        (!availableActions(fresh).includes(intent.action) ||
          fresh.writeVersion !== task.writeVersion)
      ) {
        setError('Phiên bản hoặc quyền đã thay đổi. Đóng và tải lại trước khi thao tác.');
        setChecked(false);
        return;
      }
      if (
        retry &&
        !(intent.action === 'close' || intent.action === 'handoff'
          ? fresh.canClose
          : fresh.canManage)
      ) {
        onDenied();
        return;
      }
      dispatched = true;
      const received = await exceptionService.mutate(task.id, intent.action, intent.command);
      if (!received || received.id !== task.id || !Number.isSafeInteger(received.writeVersion))
        throw new Error('Malformed mutation receipt');
      setUncertain(undefined);
      onSaved();
    } catch (e) {
      if (isExceptionDenied(e)) {
        onDenied();
        return;
      }
      if (
        e instanceof AppError &&
        /CONFLICT|CONCURRENT|VERSION|STALE|VALIDATION|INVALID/.test(e.code)
      ) {
        setError('Yêu cầu không còn hợp lệ hoặc phiên bản đã thay đổi. Đóng và tải lại dữ liệu.');
        setUncertain(undefined);
        setChecked(false);
      } else if (dispatched) {
        setUncertain(intent);
        setChecked(false);
        setError(
          'Chưa xác minh được kết quả. Kiểm tra dữ liệu đã lưu trước khi gửi lại đúng yêu cầu.',
        );
      } else
        setError('Không xác minh được quyền hoặc phiên bản. Đóng và tải lại trước khi thao tác.');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  async function reconcile() {
    if (!uncertain || lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      const permissions = await exceptionService.capabilities();
      if (!permissions.canRead) {
        onDenied();
        return;
      }
      const current = await exceptionService.get(task.id);
      setError(
        `Đã tải phiên bản ${current.writeVersion}. Có thể đối chiếu bằng đúng mã yêu cầu trước đó; không gửi lệnh mới.`,
      );
      setChecked(true);
    } catch (e) {
      if (isExceptionDenied(e)) onDenied();
      else setError('Chưa tải được trạng thái hiện tại. Không gửi lại yêu cầu.');
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  function submit() {
    if (!reason.trim() || !choices.includes(action) || pending || uncertain || error) return;
    if (typeof crypto.randomUUID !== 'function') {
      setError('Môi trường chưa hỗ trợ mã yêu cầu an toàn.');
      return;
    }
    void send({
      action,
      command: {
        writeVersion: task.writeVersion,
        idempotencyKey: crypto.randomUUID(),
        reason: reason.trim(),
        ...(action === 'assign' ? { assigneeId: assignee || null } : {}),
      },
    });
  }
  return (
    <Modal
      open
      title="Phân công / cập nhật"
      size="xl"
      onClose={onClose}
      closeDisabled={pending || (Boolean(uncertain) && !checked)}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={pending || (Boolean(uncertain) && !checked)}
            onClick={onClose}
          >
            {error ? 'Đóng và tải lại' : 'Hủy'}
          </Button>
          {uncertain ? (
            <Button
              disabled={pending}
              onClick={() => (checked ? void send(uncertain, true) : void reconcile())}
            >
              {checked ? 'Đối chiếu cùng yêu cầu' : 'Kiểm tra kết quả'}
            </Button>
          ) : (
            <Button
              disabled={
                pending ||
                !reason.trim() ||
                !choices.includes(action) ||
                Boolean(error) ||
                (action === 'assign' &&
                  (candidates.isError ||
                    candidates.isPending ||
                    (candidates.isFetching && !candidates.isFetchedAfterMount) ||
                    Boolean(
                      assignee &&
                      assignee !== '__choose__' &&
                      !candidates.data?.items.some((x) => x.id === assignee),
                    )))
              }
              isLoading={pending}
              onClick={submit}
            >
              Xác nhận
            </Button>
          )}
        </>
      }
    >
      <DetailFields
        entries={[
          ['Ngoại lệ', familyLabel[task.sourceFamily]],
          ['Phiên bản', task.writeVersion],
          ['Phụ trách hiện tại', task.assigneeName || task.assigneeId || 'Chưa phân công'],
          ['Tiến độ hiện tại', taskLabel[task.taskState]],
        ]}
      />
      <div className="space-y-4">
        <label className="block space-y-1 text-sm font-medium">
          Thao tác
          <select
            className={field}
            disabled={pending || Boolean(uncertain) || Boolean(error)}
            value={action}
            onChange={(e) => setAction(e.target.value as Action)}
          >
            {choices.map((item) => (
              <option key={item} value={item}>
                {actionLabel[item]}
              </option>
            ))}
          </select>
        </label>
        {action === 'assign' && (
          <div>
            <label className="block space-y-1 text-sm font-medium">
              Người phụ trách
              <select
                className={field}
                value={assignee}
                disabled={pending || Boolean(uncertain) || Boolean(error)}
                onChange={(e) => setAssignee(e.target.value)}
              >
                <option value="__choose__" disabled>
                  Chọn người phụ trách
                </option>
                <option value="">Chưa phân công</option>
                {assignee &&
                  assignee !== '__choose__' &&
                  !candidates.data?.items.some((x) => x.id === assignee) && (
                    <option value={assignee} disabled>
                      {task.assigneeName || assignee}
                    </option>
                  )}
                {!candidates.isError &&
                  (!candidates.isFetching || candidates.isFetchedAfterMount) &&
                  candidates.data?.items.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName || a.id}
                    </option>
                  ))}
              </select>
            </label>
            <OptionsPager
              page={candidatePage}
              hasNext={candidates.data?.hasNext}
              onPage={(p) => {
                setCandidatePage(p);
                setAssignee('__choose__');
              }}
              label="Ứng viên"
            />
            {candidates.isError && (
              <AccessError error={candidates.error} retry={() => void candidates.refetch()} />
            )}
          </div>
        )}
        <label className="block space-y-1 text-sm font-medium">
          Ghi chú hoặc bằng chứng *
          <textarea
            className={field}
            rows={4}
            maxLength={500}
            value={reason}
            disabled={pending || Boolean(uncertain) || Boolean(error)}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </label>
        <p className="rounded-lg bg-primary-50 p-3 text-sm text-primary-700">
          {action === 'handoff'
            ? 'Bàn giao vẫn giữ nguồn chưa được xử lý, không xác nhận đã khôi phục nghiệp vụ.'
            : 'Chỉ thay đổi tác vụ ngoại lệ. Không thay đổi trạng thái đơn hàng, thanh toán, tồn kho hoặc vận đơn.'}
        </p>
        {error && (
          <p role="alert" className="text-sm text-danger-700">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
function Detail({ id, keyPrefix }: { id: string; keyPrefix: string[] }) {
  const [historyPage, setHistoryPage] = useState(0);
  const [editing, setEditing] = useState<ExceptionTask>();
  const [deny, setDeny] = useState(false);
  const [success, setSuccess] = useState(false);
  const client = useQueryClient();
  const task = useQuery({
    ...baseOptions,
    queryKey: [...keyPrefix, 'detail', id],
    queryFn: () => exceptionService.get(id),
  });
  const history = useQuery({
    ...baseOptions,
    queryKey: [...keyPrefix, 'history', id, historyPage],
    queryFn: () => exceptionService.history(id, historyPage),
    enabled: task.isSuccess,
  });
  const permissions = useStaffSessionPermissions({
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const canOpen = (code: string) =>
    permissions.isSuccess &&
    permissions.data.active &&
    Array.isArray(permissions.data.permissions) &&
    permissions.data.permissions.some((x) => x.code === code && x.allowed);
  const denied = deny || isExceptionDenied(task.error) || isExceptionDenied(history.error);
  const refresh = () => {
    void client.invalidateQueries({ queryKey: keyPrefix });
  };
  useEffect(() => {
    if (denied) {
      setDeny(true);
      client.removeQueries({
        queryKey: keyPrefix,
        predicate: (q) => q.queryKey[2] !== 'capabilities',
      });
    }
  }, [denied, client, keyPrefix]);
  const row = task.data;
  useBreadcrumbLabel(
    routes.shippingExceptions.detail(id),
    row &&
      !denied &&
      !task.isError &&
      !history.isError &&
      (!task.isFetching || task.isFetchedAfterMount) &&
      (!history.isFetching || history.isFetchedAfterMount)
      ? familyLabel[row.sourceFamily]
      : undefined,
  );
  if (
    (task.isPending ||
      (task.isFetching && !task.isFetchedAfterMount) ||
      history.isPending ||
      (history.isFetching && !history.isFetchedAfterMount)) &&
    !denied &&
    !task.isError &&
    !history.isError
  )
    return <p role="status">Đang tải ngoại lệ…</p>;
  if (denied || task.isError || history.isError || !row)
    return (
      <>
        <Link to={routes.shippingExceptions.list} className={linkClass}>
          ← Về danh sách
        </Link>
        {denied ? (
          <ErrorCard
            message="Quyền truy cập đã thay đổi hoặc không tìm thấy ngoại lệ."
            onRetry={() => window.location.reload()}
          />
        ) : (
          <AccessError error={task.error || history.error} retry={() => window.location.reload()} />
        )}
      </>
    );
  return (
    <div className="space-y-4">
      <Link to={routes.shippingExceptions.list} className={linkClass}>
        ← Về danh sách
      </Link>
      <PageHeader
        title={familyLabel[row.sourceFamily]}
        description={row.id}
        actions={
          availableActions(row).length > 0 ? (
            <Button
              onClick={() => {
                setSuccess(false);
                setEditing(row);
              }}
            >
              Phân công / cập nhật
            </Button>
          ) : undefined
        }
      />
      <p
        role="status"
        className="rounded-lg border border-primary-200 bg-primary-50 p-3 text-sm text-primary-700"
      >
        {row.sourceResolved
          ? 'Nguồn đã có bằng chứng kết thúc.'
          : 'Nguồn chưa được xác minh đã xử lý.'}{' '}
        {row.taskState === 'HANDOFF'
          ? 'Đã bàn giao tác vụ; không đồng nghĩa nguồn đã khôi phục.'
          : ''}
      </p>
      {success && (
        <p role="status" className="text-success-700">
          Đã xử lý yêu cầu. Dữ liệu được tải lại từ máy chủ.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={panel}>
          <h2 className={head}>Nguồn và tác động</h2>
          <DetailFields
            entries={[
              ['Nguồn ngoại lệ', sourceLabel[row.sourceState]],
              [
                'Đơn hàng',
                canOpen('order.read') ? (
                  <Link className={linkClass} to={routes.orders.detail(row.orderId)}>
                    {row.orderCode || row.orderId}
                  </Link>
                ) : (
                  row.orderCode || row.orderId
                ),
              ],
              [
                'Vận đơn',
                row.shipmentId ? (
                  canOpen('shipment.read') ? (
                    <Link className={linkClass} to={routes.shipments.detail(row.shipmentId)}>
                      {row.shipmentCode || row.shipmentId}
                    </Link>
                  ) : (
                    row.shipmentCode || row.shipmentId
                  )
                ) : (
                  'Chưa có vận đơn'
                ),
              ],
              ['Nhà vận chuyển', textOrDash(row.carrier)],
              ['Kho', <WarehouseNames task={row} />],
              ['Ghi nhận', formatDateTime(row.createdAt)],
              ['Bằng chứng nguồn', row.sourceEvidenceId || 'Chưa có'],
              ['Phiên bản nguồn', row.sourceVersion ?? 'Chưa có'],
              ['Đối soát phí/COD', 'Chưa có nguồn được phê duyệt'],
            ]}
          />
        </section>
        <section className={panel}>
          <h2 className={head}>Tiến độ xử lý</h2>
          <DetailFields
            single
            entries={[
              ['Trạng thái tác vụ', <Status task={row} />],
              ['Người phụ trách', row.assigneeName || row.assigneeId || 'Chưa phân công'],
              ['Ưu tiên', 'Chưa phân loại'],
              ['Hạn xử lý', 'Chưa cấu hình'],
              ['Phiên bản', row.writeVersion],
            ]}
          />
        </section>
      </div>
      <section className={panel}>
        <h2 className={head}>Lịch sử tác vụ</h2>
        {history.isPending ? (
          <p className="p-4" role="status">
            Đang tải lịch sử…
          </p>
        ) : !history.data?.items.length ? (
          <p className="p-8 text-center text-muted">Chưa có thay đổi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-canvas text-xs text-muted">
                <tr>
                  {['Thời điểm', 'Người thao tác', 'Thay đổi', 'Ghi chú'].map((h) => (
                    <th key={h} className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.data.items.map((h) => (
                  <tr key={h.id}>
                    <td className={cell}>{formatDateTime(h.createdAt)}</td>
                    <td className={cell}>{h.actorId || 'Hệ thống'}</td>
                    <td className={cell}>
                      {historyLabel[h.action] || h.action}
                      <br />
                      {snapshotText(h.beforeState)} → {snapshotText(h.afterState)}
                    </td>
                    <td className={cell}>{h.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager data={history.data} page={historyPage} onPage={setHistoryPage} />
      </section>
      {editing && availableActions(row).length > 0 && (
        <UpdateDialog
          task={editing}
          onClose={() => {
            setEditing(undefined);
            refresh();
          }}
          onSaved={() => {
            setEditing(undefined);
            setSuccess(true);
            refresh();
          }}
          onDenied={() => {
            setEditing(undefined);
            setDeny(true);
          }}
        />
      )}
    </div>
  );
}
function Sla() {
  return (
    <div className="space-y-4">
      <Link to={routes.shippingExceptions.list} className={linkClass}>
        ← Về danh sách
      </Link>
      <PageHeader title="Cấu hình thời hạn xử lý (SLA)" />
      <p className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800">
        Chưa thiết lập thời hạn xử lý. Không có thời hạn, mức ưu tiên hoặc quy tắc mặc định.
      </p>
      <section className={panel}>
        <h2 className={head}>Phạm vi quy tắc và lịch sử</h2>
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          {['Loại ngoại lệ', 'Ưu tiên', 'Kho', 'Nhà vận chuyển'].map((label) => (
            <FilterSelect
              key={label}
              label={label}
              value=""
              disabled
              options={[]}
              onChange={() => {}}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span>Thời hạn · Chưa cấu hình</span>
          <span>Phiên bản · Chưa có</span>
          <span>Lịch sử · Chưa có bản ghi</span>
          <Button variant="secondary" disabled>
            Xem trước ảnh hưởng
          </Button>
        </div>
      </section>
    </div>
  );
}
export function ExceptionPage({ sla = false }: { sla?: boolean }) {
  const { id } = useParams();
  const access = useExceptionAccess();
  return (
    <AdminLayout>
      {access.canRead ? (
        sla ? (
          <Sla />
        ) : id ? (
          <Detail id={id} key={access.actor + id} keyPrefix={access.key} />
        ) : (
          <Queue key={access.actor} keyPrefix={access.key} />
        )
      ) : (
        <p role="status">Đang kiểm tra quyền ngoại lệ vận đơn…</p>
      )}
    </AdminLayout>
  );
}
