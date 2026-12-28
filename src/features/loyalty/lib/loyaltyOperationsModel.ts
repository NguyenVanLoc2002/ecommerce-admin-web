import { backendCode, forbidden, idPattern, pointText } from './loyaltyModel';
import type {
  OperationsCapabilities, OperationsCommand, OperationsState, OperationsAction, Preparation, ReportFilter,
} from '../types/loyaltyOperations.types';

export const prepLabel = (value?: Preparation | null) =>
  value === 'NOT_STARTED' ? 'Chưa bắt đầu' : value === 'PREPARING' ? 'Đang chuẩn bị' : value === 'READY' ? 'Sẵn sàng' : 'Không rõ (UNKNOWN)';

export const assignmentLabel = (state?: Pick<OperationsState, 'assignmentKnown' | 'assigneeId'> | null) =>
  !state || !state.assignmentKnown ? 'Không rõ (UNKNOWN)' : state.assigneeId || 'Chưa phân công';

export const opsActionLabels: Record<OperationsAction, string> = {
  ASSIGN: 'Phân công / đổi người', UNASSIGN: 'Bỏ phân công', PREPARE: 'Bắt đầu chuẩn bị',
  READY: 'Đánh dấu sẵn sàng', REOPEN: 'Mở lại chuẩn bị',
};

const lifecycleHistoryLabels: Record<string, string> = {
  CREATE_CYCLE: 'Khởi tạo chu kỳ', REPLACE_CYCLE: 'Khởi tạo chu kỳ thay thế', REASSIGN: 'Đổi người phụ trách',
};
export const operationsHistoryLabel = (action: string) =>
  lifecycleHistoryLabels[action] ?? opsActionLabels[action as OperationsAction] ?? 'Thao tác chưa xác định';

export function assignmentCoverage(known: number | null | undefined, unknown: number | null | undefined) {
  if (known == null || unknown == null || !Number.isSafeInteger(known) || !Number.isSafeInteger(unknown) || known < 0 || unknown < 0) return 'Không có dữ liệu độ phủ (NOT_AVAILABLE)';
  if (known === 0 && unknown === 0) return 'Không có sự kiện trong kỳ';
  if (unknown === 0) return 'Độ phủ phân công: đầy đủ';
  if (known === 0) return 'Độ phủ phân công: không có bằng chứng (NOT_AVAILABLE)';
  return 'Độ phủ phân công: một phần (PARTIAL)';
}

export const destinationPreparation = (action: OperationsAction): Preparation | undefined =>
  action === 'PREPARE' || action === 'REOPEN' ? 'PREPARING' : action === 'READY' ? 'READY' : undefined;

export const isManager = (role: unknown) => role === 'ADMIN' || role === 'SUPER_ADMIN';

export const canCommand = (capabilities: OperationsCapabilities | undefined, command: OperationsCommand, role: unknown) =>
  command.kind === 'assignment'
    ? isManager(role) && capabilities?.assignmentManage === true
    : capabilities?.preparationWrite === true;

export const visibleOperationsActions = (
  actions: readonly OperationsAction[] | undefined, capabilities: OperationsCapabilities | undefined, role: unknown,
) => (actions ?? []).filter((a) => {
  if (a === 'ASSIGN' || a === 'UNASSIGN') return isManager(role) && capabilities?.assignmentManage === true;
  if (a === 'REOPEN') return isManager(role) && capabilities?.preparationWrite === true;
  return (a === 'PREPARE' || a === 'READY') && capabilities?.preparationWrite === true;
});

export const safeRevision = (value: number | null | undefined) => value != null && Number.isSafeInteger(value) && value >= 0;
export const reportCount = (value: number | null | undefined) =>
  value == null ? 'Không có dữ liệu' : !safeRevision(value) ? 'Vượt giới hạn số chính xác' : pointText(value);
export const signedPoints = (value: number | null | undefined) =>
  value == null ? 'Không có dữ liệu' : !Number.isSafeInteger(value) ? 'Vượt giới hạn số chính xác' : value > 0 ? '+' + pointText(value) : value < 0 ? '−' + pointText(-value) : pointText(0);

export function vietnamReportDefaults(now = Date.now()): Required<Pick<ReportFilter, 'fromDate' | 'toDate'>> {
  const to = new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
  const from = new Date(Date.parse(to + 'T00:00:00Z') - 30 * 86_400_000).toISOString().slice(0, 10);
  return { fromDate: from, toDate: to };
}

function day(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

export function reportFilterError(filter: ReportFilter) {
  const from = day(filter.fromDate), to = day(filter.toDate);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 'Chọn ngày bắt đầu và kết thúc hợp lệ.';
  if (to - from > 89 * 86_400_000) return 'Kỳ báo cáo tối đa 90 ngày (bao gồm ngày đầu và cuối).';
  if (filter.programId && !idPattern.test(filter.programId)) return 'Mã chương trình phải là UUID hợp lệ.';
  if (filter.rewardId && !idPattern.test(filter.rewardId)) return 'Mã quà phải là UUID hợp lệ.';
  return null;
}

export const reportError = (error: unknown) => {
  if (forbidden(error)) return 'Quyền báo cáo không còn hiệu lực.';
  if (backendCode(error) === 'CONCURRENT_MODIFICATION' || backendCode(error) === 'NOT_FOUND') return 'Báo cáo đã hết hạn hoặc không còn hiệu lực. Tạo ảnh chụp kỳ mới để tiếp tục.';
  if (backendCode(error) === 'VALIDATION_ERROR') return 'Báo cáo vượt giới hạn hoặc đã có hai ảnh chụp đang hoạt động. Thu hẹp phạm vi hoặc đợi ảnh chụp hết hạn (5 phút). Không có kết quả đầy đủ.';
  return 'Chưa xác định được kết quả yêu cầu. Ảnh chụp có thể đã được tạo; kiểm tra quyền và thử lại sau nếu cần.';
};

export type SafeOperationsRecovery =
  | { kind: 'assignment'; revision: number; assigneeId: string | null }
  | { kind: 'preparation'; revision: number; preparation: Preparation };

export function safeRecovery(command: OperationsCommand): SafeOperationsRecovery {
  return command.kind === 'assignment'
    ? { kind: 'assignment', revision: command.body.revision, assigneeId: command.body.assigneeId }
    : { kind: 'preparation', revision: command.body.revision, preparation: command.body.preparation };
}
export function readSafeOperationsRecovery(value: unknown): SafeOperationsRecovery | undefined {
  if (typeof value !== 'object' || value === null || !('kind' in value) || !('revision' in value)
      || typeof value.revision !== 'number' || value.revision < 0 || !Number.isSafeInteger(value.revision)) return undefined;
  if (value.kind === 'assignment' && 'assigneeId' in value && (value.assigneeId === null || typeof value.assigneeId === 'string' && idPattern.test(value.assigneeId))) {
    return { kind: value.kind, revision: value.revision, assigneeId: value.assigneeId };
  }
  if (value.kind === 'preparation' && 'preparation' in value && (value.preparation === 'PREPARING' || value.preparation === 'READY')) {
    return { kind: value.kind, revision: value.revision, preparation: value.preparation };
  }
  return undefined;
}
export const recoverCommand = (recovery: SafeOperationsRecovery, reason: string): OperationsCommand =>
  recovery.kind === 'assignment'
    ? { kind: recovery.kind, body: { revision: recovery.revision, assigneeId: recovery.assigneeId, reason } }
    : { kind: recovery.kind, body: { revision: recovery.revision, preparation: recovery.preparation, reason } };
