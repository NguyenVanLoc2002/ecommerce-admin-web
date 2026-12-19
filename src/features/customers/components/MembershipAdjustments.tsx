import { useEffect, useId, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { hasPermission, usePermission } from '@/constants/permissions';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { FormField } from '@/shared/components/form/FormField';
import { Pagination } from '@/shared/components/table/Pagination';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { staffPermissionService } from '@/features/users/services/staffPermissionService';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import {
  type AdjustmentCommand,
  useMembershipAdjustmentCommand,
  useMembershipAdjustments,
} from '../hooks/useCustomerMembership';
import type { AdminCustomer } from '../types/customer.types';
import type { AdjustmentInput, MembershipAdjustment } from '../types/membership.types';
import { formatDelta, formatPoints } from './membershipFormatting';
import {
  isMembershipOutcomeUnconfirmed,
  MembershipIntentError,
  submitMembershipIntent,
} from './membershipAdjustmentIntent';

const DEFAULT_PAGE_SIZE = 20;
const parseInteger = (text: string) => {
  const value = Number(text.trim());
  return /^-?\d+$/.test(text.trim()) && Number.isSafeInteger(value) ? value : null;
};
const integer = z.string().trim().refine((value) => parseInteger(value) !== null, 'Nhập số nguyên trong phạm vi hỗ trợ.');
const adjustmentSchema = z.object({
  availableDelta: integer,
  qualifyingDelta: integer,
  reason: z.string().trim().min(1, 'Nhập lý do.').max(500, 'Lý do tối đa 500 ký tự.'),
  documentRef: z.string().trim().min(1, 'Nhập mã chứng từ.').max(100, 'Mã chứng từ tối đa 100 ký tự.'),
});

type FormValues = z.infer<typeof adjustmentSchema>;
const DEFAULT_VALUES: FormValues = { availableDelta: '0', qualifyingDelta: '0', reason: '', documentRef: '' };
type Dialog = { type: 'propose'; openedAt: number } |
  { type: 'approve'; adjustment: MembershipAdjustment; openedAt: number };
type Provisional = { available: number; qualifying: number | null };

function customerName(customer: AdminCustomer) {
  return [customer.lastName, customer.firstName].filter(Boolean).join(' ');
}

export function MembershipAdjustments({ customer, actorId }: { customer: AdminCustomer; actorId: string }) {
  const [dialog, setDialog] = useState<Dialog>();
  const [result, setResult] = useState<MembershipAdjustment>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  const canApprove = usePermission('membership', 'approve');
  const customerId = customer.id;
  const { data, error, isError, isLoading, refetch } = useMembershipAdjustments(customerId, page, size);
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';
  const canShowDialog = !!dialog && !forbidden && (dialog.type === 'propose' || canApprove);

  return (
    <section aria-labelledby="adjustments-heading" className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="adjustments-heading" className="text-base font-semibold">Điều chỉnh điểm</h2>
          <p className="mt-1 text-sm text-gray-600">Điểm chỉ thay đổi sau khi đề nghị được duyệt và ghi sổ.</p>
        </div>
        {data && !isError && (
          <Button onClick={() => setDialog({ type: 'propose', openedAt: Date.now() })}>Đề nghị điều chỉnh</Button>
        )}
      </div>
      {result && !isError && (
        <p role="status" className="break-all rounded-md bg-success-50 px-3 py-2 text-sm text-success-700">
          {result.status === 'APPROVED' ? 'Đã duyệt và ghi sổ.' : 'Đã gửi đề nghị. Chưa thay đổi số dư.'} Mã: {result.id}
        </p>
      )}
      {isLoading ? (
        <div role="status" aria-label="Đang tải đề nghị"><SkeletonTable rows={2} /></div>
      ) : isError ? (
        <div role="alert">
          <ErrorCard
            message={forbidden ? 'Bạn không có quyền xem đề nghị điều chỉnh.' : 'Không tải được đề nghị điều chỉnh.'}
            onRetry={forbidden ? undefined : () => void refetch()}
          />
        </div>
      ) : data && (
        <>
          {data.items.length === 0 && <p className="text-sm text-gray-600">Trang này chưa có đề nghị điều chỉnh.</p>}
          <ul className="divide-y divide-line">
            {data.items.map((item) => {
              const approved = item.status === 'APPROVED';
              return (
                <li key={item.id} className="space-y-2 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                      <Badge dot variant={approved ? 'success' : 'warning'}>{approved ? 'Đã ghi sổ' : 'Chờ duyệt'}</Badge>
                      <span className="break-words tabular-nums">Khả dụng {formatDelta(item.availableDelta)}</span>
                      <span className="break-words tabular-nums">Xét hạng {formatDelta(item.qualifyingDelta)}</span>
                    </div>
                    {canApprove && actorId !== item.requestedBy && item.status === 'PENDING' && (
                      <Button size="sm" variant="secondary" onClick={() => setDialog({ type: 'approve', adjustment: item, openedAt: Date.now() })}>
                        Xem và duyệt
                      </Button>
                    )}
                  </div>
                  <dl className="grid gap-x-4 gap-y-1 text-gray-600 sm:grid-cols-[max-content_minmax(0,1fr)] [&>dd]:min-w-0 [&>dd]:break-words">
                    <dt>Mã đề nghị</dt><dd>{item.id}</dd>
                    <dt>Người lập</dt><dd>{item.requestedBy}</dd>
                    <dt>Lý do</dt><dd className="whitespace-pre-wrap">{item.reason}</dd>
                    <dt>Mã chứng từ</dt><dd>{item.documentRef}</dd>
                    {item.approvedBy && <><dt>Người duyệt</dt><dd>{item.approvedBy}</dd></>}
                  </dl>
                </li>
              );
            })}
          </ul>
          {data.totalItems > 0 && (
            <Pagination pagination={data} onPageChange={setPage} onPageSizeChange={(value) => { setPage(0); setSize(value); }} />
          )}
        </>
      )}
      {canShowDialog && (
        <AdjustmentDialog
          customer={customer}
          actorId={actorId}
          dialog={dialog}
          onClose={() => setDialog(undefined)}
          onSuccess={(adjustment) => {
            setResult(adjustment);
            if (dialog.type === 'propose') setPage(0);
            setDialog(undefined);
          }}
        />
      )}
    </section>
  );
}

function ImpactTable({ balance, availableDelta, qualifyingDelta }: {
  balance: Provisional;
  availableDelta: number | null;
  qualifyingDelta: number | null;
}) {
  const rows = [
    { name: 'Khả dụng', now: balance.available, delta: availableDelta },
    { name: 'Xét hạng', now: balance.qualifying, delta: qualifyingDelta },
  ];
  return (
    <div className="min-w-0 rounded-lg border border-line">
      <table className="w-full table-fixed divide-y divide-line text-xs sm:text-sm">
        <caption className="px-3 py-2 text-left font-semibold">Số dư dự kiến</caption>
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th scope="col" className="px-2 py-2 text-left">Loại điểm</th>
            <th scope="col" className="px-2 py-2 text-right">Hiện tại</th>
            <th scope="col" className="px-2 py-2 text-right">Thay đổi</th>
            <th scope="col" className="px-2 py-2 text-right">Sau duyệt</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ name, now, delta }) => {
            const total = now !== null && delta !== null ? now + delta : null;
            return (
              <tr key={name}>
                <th scope="row" className="px-2 py-2 text-left font-medium">{name}</th>
                <td className="break-all px-2 py-2 text-right tabular-nums">{now === null ? '—' : formatPoints(now)}</td>
                <td className={`break-all px-2 py-2 text-right tabular-nums ${delta === null || delta === 0 ? '' : delta > 0 ? 'text-success-700' : 'text-danger-700'}`}>
                  {delta === null ? '—' : formatDelta(delta)}
                </td>
                <td className="break-all px-2 py-2 text-right font-semibold tabular-nums">
                  {total === null || !Number.isSafeInteger(total) ? '—' : formatPoints(total)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-3 py-2 text-xs text-gray-600">Đây là dự kiến. Số dư chính thức do máy chủ kiểm tra khi duyệt.</p>
    </div>
  );
}

function errorLabel(error: AppError) {
  switch (error.code) {
    case 'FORBIDDEN': return 'Bạn không có quyền thực hiện thao tác này.';
    case 'LOYALTY_INVALID_TRANSITION': return 'Đề nghị đã được xử lý ở phiên khác. Hãy xem trạng thái mới nhất.';
    case 'CUSTOMER_NOT_FOUND': return 'Hồ sơ khách hàng không còn khả dụng.';
    case 'NOT_FOUND': return 'Không tìm thấy đề nghị điều chỉnh.';
    case 'VALIDATION_ERROR':
      return error.message === 'Points balance cannot be negative'
        ? 'Không đủ điểm để duyệt thay đổi này.'
        : error.message === 'Points balance is out of range'
          ? 'Số dư sau điều chỉnh vượt phạm vi hỗ trợ.'
          : 'Dữ liệu không hợp lệ. Kiểm tra điểm và chứng từ.';
    default: return 'Không thực hiện được yêu cầu.';
  }
}

function AdjustmentDialog({ customer, actorId, dialog, onClose, onSuccess }: {
  customer: AdminCustomer;
  actorId: string;
  dialog: Dialog;
  onClose: () => void;
  onSuccess: (result: MembershipAdjustment) => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState<AdjustmentInput>();
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const submitting = useRef(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const mutation = useMembershipAdjustmentCommand(customer.id);
  const form = useForm<FormValues>({ resolver: zodResolver(adjustmentSchema), defaultValues: DEFAULT_VALUES });
  const accepting = dialog.type === 'approve' ? dialog.adjustment : undefined;
  const [available, qualifying] = useWatch({ control: form.control, name: ['availableDelta', 'qualifyingDelta'] });
  const balance = {
    available: customer.membership?.availablePoints ?? customer.loyaltyPoints,
    qualifying: customer.membership?.qualifyingPoints ?? null,
  };

  useEffect(() => {
    if (draft) reviewHeading.current?.focus();
  }, [draft]);

  const request = form.handleSubmit((fields) => {
    const { reason, documentRef } = fields;
    const input = {
      reason,
      documentRef,
      availableDelta: Number(fields.availableDelta),
      qualifyingDelta: Number(fields.qualifyingDelta),
    };
    if (!accepting && input.availableDelta === 0 && input.qualifyingDelta === 0) {
      form.setError('availableDelta', { message: 'Ít nhất một loại điểm phải thay đổi.' }, { shouldFocus: true });
      return;
    }
    if (accepting) {
      void send({ reason, documentRef });
    } else {
      setSubmitError(undefined);
      setDraft(input);
    }
  });

  async function send(body: AdjustmentInput | { reason: string; documentRef: string }) {
    if (submitting.current) return;
    const approval = accepting;
    const action = approval ? { action: 'approve' as const, id: approval.id, body } :
      'availableDelta' in body ? { action: 'propose' as const, body } : null;
    if (!action) return;
    if (!hasPermission('membership', approval ? 'approve' : 'adjust')) {
      setSubmitError('Phiên hoặc quyền đã thay đổi. Chưa gửi yêu cầu từ phiên này.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setSubmitError(undefined);
    try {
      const result = await submitMembershipIntent({
        actorId,
        customerId: customer.id,
        operation: approval ? `approve:${approval.id}` : 'propose',
        body,
        openedAt: dialog.openedAt,
        authorize: async () => {
          const before = useAuthStore.getState();
          const current = await staffPermissionService.getOwn(AbortSignal.timeout(7000)).catch(() => {
            throw new MembershipIntentError('Không xác minh được phiên hiện tại. Chưa gửi yêu cầu.');
          });
          const after = useAuthStore.getState();
          const mayAct = approval ? current.roles.includes('SUPER_ADMIN') :
            current.roles.some((role) => role === 'ADMIN' || role === 'SUPER_ADMIN');
          if (!before.user || !after.user || before.user.email !== after.user.email ||
              before.user.id !== after.user.id || current.userId !== actorId || !current.active || !mayAct ||
              !current.permissions.some(({ code, allowed }) => code === 'customer.read' && allowed) ||
              !hasPermission('membership', approval ? 'approve' : 'adjust')) {
            throw new MembershipIntentError('Phiên hoặc quyền đã thay đổi. Chưa gửi yêu cầu từ phiên này.');
          }
        },
        send: async (key) => {
          const command: AdjustmentCommand = { ...action, key };
          const value = await mutation.mutateAsync(command);
          if (!value?.id || value.customerId !== customer.id ||
              (approval ? value.status !== 'APPROVED' || value.id !== approval.id : value.status !== 'PENDING')) {
            throw new Error('Unconfirmed membership command response');
          }
          return value;
        },
      });
      onSuccess(result);
    } catch (error) {
      if (error instanceof AppError && error.fieldErrors?.length) {
        let fieldError = false;
        for (const { field } of error.fieldErrors) {
          if (field === 'reason' || field === 'documentRef' || field === 'availableDelta' || field === 'qualifyingDelta') {
            form.setError(field, { message: 'Kiểm tra trường này theo yêu cầu của hệ thống.' });
            fieldError = true;
          }
        }
        if (fieldError) setDraft(undefined);
      }
      setSubmitError(error instanceof MembershipIntentError
        ? error.message
        : isMembershipOutcomeUnconfirmed(error)
          ? 'Chưa xác nhận được kết quả. Hãy thử lại với đúng thông tin đang xem để đối soát.'
          : error instanceof AppError ? errorLabel(error) : 'Không thực hiện được yêu cầu.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const isSubmitting = busy || form.formState.isSubmitting;
  return (
    <Modal
      open
      size="xl"
      closeDisabled={isSubmitting}
      closeOnBackdropClick={false}
      onClose={onClose}
      title={accepting ? 'Duyệt điều chỉnh điểm' : draft ? 'Xác nhận gửi đề nghị' : 'Đề nghị điều chỉnh điểm'}
      footer={
        <>
          <Button variant="secondary" disabled={isSubmitting} onClick={draft ? () => { setDraft(undefined); setSubmitError(undefined); } : onClose}>
            {draft ? 'Quay lại' : 'Hủy'}
          </Button>
          {draft ? (
            <Button key="confirm" type="button" isLoading={isSubmitting} onClick={() => void send(draft)}>Xác nhận gửi</Button>
          ) : (
            <Button key="review" type="submit" form={formId} isLoading={isSubmitting}>
              {accepting ? 'Duyệt và ghi sổ' : 'Xem lại'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <p className="break-words rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-900">
          Khách hàng <strong className="ml-1">{customerName(customer)}</strong>
          <span className="ml-2 break-all text-xs text-gray-600">{customer.id}</span>
        </p>
        {accepting && (
          <div className="space-y-1 break-words rounded-lg border border-line bg-gray-50 px-3 py-2 text-sm">
            <p>Người lập: {accepting.requestedBy}</p>
            <p className="whitespace-pre-wrap">Lý do đề nghị: {accepting.reason}</p>
            <p>Mã chứng từ đề nghị: {accepting.documentRef}</p>
          </div>
        )}
        {draft && <h3 ref={reviewHeading} tabIndex={-1} className="text-sm font-semibold">Kiểm tra tác động và chứng từ</h3>}
        <ImpactTable
          balance={balance}
          availableDelta={accepting?.availableDelta ?? draft?.availableDelta ?? parseInteger(available)}
          qualifyingDelta={accepting?.qualifyingDelta ?? draft?.qualifyingDelta ?? parseInteger(qualifying)}
        />
        {draft ? (
          <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0"><dt className="text-gray-600">Lý do</dt><dd className="break-words whitespace-pre-wrap font-medium">{draft.reason}</dd></div>
            <div className="min-w-0"><dt className="text-gray-600">Mã chứng từ</dt><dd className="break-words font-medium">{draft.documentRef}</dd></div>
          </dl>
        ) : (
          <FormProvider {...form}>
            <form id={formId} className="space-y-4" onSubmit={(event) => void request(event)} noValidate>
              {!accepting && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField name="availableDelta" label="Thay đổi điểm khả dụng" disabled={isSubmitting} required />
                  <FormField name="qualifyingDelta" label="Thay đổi điểm xét hạng" disabled={isSubmitting} required />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField name="reason" label={accepting ? 'Lý do duyệt' : 'Lý do'} multiline disabled={isSubmitting} required />
                <FormField name="documentRef" label={accepting ? 'Mã chứng từ duyệt' : 'Mã chứng từ'} disabled={isSubmitting} required />
              </div>
            </form>
          </FormProvider>
        )}
        {!accepting && <p className="text-sm text-gray-600">Một Super Admin khác phải duyệt đề nghị trước khi ghi sổ.</p>}
        {submitError && <p role="alert" className="break-words text-sm text-danger-700">{submitError}</p>}
      </div>
    </Modal>
  );
}
