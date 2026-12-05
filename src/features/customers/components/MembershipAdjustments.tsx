import { useId, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';
import { z } from 'zod';
import { usePermission } from '@/constants/permissions';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { FormField } from '@/shared/components/form/FormField';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import {
  type AdjustmentCommand,
  useMembershipAdjustmentCommand,
  useMembershipAdjustments,
} from '../hooks/useCustomerMembership';
import type { MembershipAdjustment } from '../types/membership.types';
import { formatDelta } from './membershipFormatting';

const DEFAULT_PAGE_SIZE = 20;
const integer = z
  .string()
  .trim()
  .refine(
    (value) => /^-?\d+$/.test(value) && Number.isSafeInteger(Number(value)),
    'Enter a whole number within the supported range.',
  );
const adjustmentSchema = z.object({
  availableDelta: integer,
  qualifyingDelta: integer,
  reason: z.string().trim().min(1, 'A reason is required.').max(500),
  documentRef: z.string().trim().min(1, 'A document code is required.').max(100),
});

type FormValues = z.infer<typeof adjustmentSchema>;
const DEFAULT_VALUES: FormValues = {
  availableDelta: '0',
  qualifyingDelta: '0',
  reason: '',
  documentRef: '',
};
type Attempt = { fingerprint: string; key: string };
type Dialog = { type: 'propose' } | { type: 'approve'; adjustment: MembershipAdjustment };

export function MembershipAdjustments({ customerId }: { customerId: string }) {
  const [dialog, setDialog] = useState<Dialog>();
  const [result, setResult] = useState<MembershipAdjustment>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  const attempts = useRef(new Map<string, Attempt>());
  const canApprove = usePermission('membership', 'approve');
  const actorId = useAuthStore((state) => state.user?.id);
  const { data, error, isError, isLoading, refetch } = useMembershipAdjustments(
    customerId,
    page,
    size,
  );
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  return (
    <section
      aria-labelledby="adjustments-heading"
      className="space-y-4 rounded-lg border bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="adjustments-heading" className="text-base font-semibold">
          Points adjustments
        </h2>
        {data && !isError && (
          <Button onClick={() => setDialog({ type: 'propose' })}>Request adjustment</Button>
        )}
      </div>
      {result && !isError && (
        <p role="status" className="break-words text-sm text-success-700">
          {result.status === 'APPROVED'
            ? 'Adjustment approved and posted.'
            : 'Adjustment sent for approval.'}{' '}
          Reference {result.id}
        </p>
      )}
      {isLoading ? (
        <div role="status" aria-label="Loading adjustments">
          <SkeletonTable rows={2} />
        </div>
      ) : isError ? (
        <div role="alert">
          <ErrorCard
            message={
              forbidden
                ? 'You do not have permission to view adjustments.'
                : 'Could not load adjustments.'
            }
            onRetry={forbidden ? undefined : () => void refetch()}
          />
        </div>
      ) : (
        data && (
          <>
            {data.items.length === 0 && (
              <p className="text-sm text-gray-600">No adjustment requests on this page.</p>
            )}
            <ul className="divide-y divide-gray-200">
              {data.items.map((item) => (
                <li key={item.id} className="space-y-2 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">
                      {item.status === 'APPROVED' ? 'Approved' : 'Pending approval'} · Available{' '}
                      {formatDelta(item.availableDelta)} · Qualifying{' '}
                      {formatDelta(item.qualifyingDelta)}
                    </p>
                    {canApprove &&
                      actorId &&
                      actorId !== item.requestedBy &&
                      item.status === 'PENDING' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setDialog({ type: 'approve', adjustment: item })}
                        >
                          Review adjustment
                        </Button>
                      )}
                  </div>
                  <dl className="grid gap-x-4 gap-y-1 break-words text-gray-600 sm:grid-cols-[max-content_minmax(0,1fr)]">
                    <dt>Request ID</dt>
                    <dd>{item.id}</dd>
                    <dt>Requested by</dt>
                    <dd>{item.requestedBy}</dd>
                    <dt>Request reason</dt>
                    <dd>{item.reason}</dd>
                    <dt>Document code</dt>
                    <dd>{item.documentRef}</dd>
                    {item.approvedBy && (
                      <>
                        <dt>Approved by</dt>
                        <dd>{item.approvedBy}</dd>
                      </>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
            {data.totalItems > 0 && (
              <Pagination
                pagination={data}
                onPageChange={setPage}
                onPageSizeChange={(value) => {
                  setPage(0);
                  setSize(value);
                }}
              />
            )}
          </>
        )
      )}
      {dialog && (
        <AdjustmentDialog
          customerId={customerId}
          dialog={dialog}
          attempts={attempts.current}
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

function AdjustmentDialog({
  customerId,
  dialog,
  attempts,
  onClose,
  onSuccess,
}: {
  customerId: string;
  dialog: Dialog;
  attempts: Map<string, Attempt>;
  onClose: () => void;
  onSuccess: (result: MembershipAdjustment) => void;
}) {
  const formId = useId();
  const submitting = useRef(false);
  const mutation = useMembershipAdjustmentCommand(customerId);
  const form = useForm<FormValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: DEFAULT_VALUES,
  });
  const approving = dialog.type === 'approve';
  const scope = approving ? dialog.adjustment.id : 'proposal';
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (fields) => {
    if (submitting.current) return;
    const { reason, documentRef } = fields;
    const evidence = { reason, documentRef };
    const input = {
      ...evidence,
      availableDelta: Number(fields.availableDelta),
      qualifyingDelta: Number(fields.qualifyingDelta),
    };
    if (!approving && input.availableDelta === 0 && input.qualifyingDelta === 0) {
      form.setError('availableDelta', {
        message: 'Enter a nonzero change for at least one balance.',
      });
      return;
    }

    const fingerprint = JSON.stringify(approving ? evidence : input);
    const previous = attempts.get(scope);
    const key = previous?.fingerprint === fingerprint ? previous.key : crypto.randomUUID();
    attempts.set(scope, { fingerprint, key });
    const command: AdjustmentCommand = approving
      ? { action: 'approve', id: dialog.adjustment.id, body: evidence, key }
      : { action: 'propose', body: input, key };
    submitting.current = true;

    try {
      const result = await mutation.mutateAsync(command);
      attempts.delete(scope);
      onSuccess(result);
    } catch (error) {
      const uncertain =
        !(error instanceof AppError) ||
        [
          'INTERNAL_SERVER_ERROR',
          'IDEMPOTENCY_REQUEST_IN_PROGRESS',
          'SERVICE_UNAVAILABLE',
        ].includes(error.code);
      if (!uncertain) attempts.delete(scope);
      if (error instanceof AppError && error.fieldErrors?.length) {
        for (const { field, message } of error.fieldErrors) {
          if (
            field === 'reason' ||
            field === 'documentRef' ||
            field === 'availableDelta' ||
            field === 'qualifyingDelta'
          ) {
            form.setError(field, { message });
          }
        }
      }
      form.setError('root.server', {
        message: uncertain
          ? 'The result is unconfirmed. Retry with the same details to check this request.'
          : error instanceof AppError
            ? error.message
            : 'Could not submit the adjustment.',
      });
    } finally {
      submitting.current = false;
    }
  });

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting.current) onClose();
      }}
      closeOnBackdropClick={false}
      title={approving ? 'Approve points adjustment' : 'Request points adjustment'}
      description={
        approving
          ? `Requested changes: available ${formatDelta(dialog.adjustment.availableDelta)}, qualifying ${formatDelta(dialog.adjustment.qualifyingDelta)}.`
          : 'A different Super Admin must approve this request before it changes the balances.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={isSubmitting}>
            {approving ? 'Approve adjustment' : 'Send for approval'}
          </Button>
        </>
      }
    >
      {approving && (
        <div className="mb-4 space-y-1 break-words rounded-md bg-gray-50 p-3 text-sm">
          <p>Requested by {dialog.adjustment.requestedBy}</p>
          <p>{dialog.adjustment.reason}</p>
          <p>Request document {dialog.adjustment.documentRef}</p>
        </div>
      )}
      <FormProvider {...form}>
        <form id={formId} className="space-y-4" onSubmit={(event) => void submit(event)} noValidate>
          {!approving && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                name="availableDelta"
                label="Available points change"
                disabled={isSubmitting}
                required
              />
              <FormField
                name="qualifyingDelta"
                label="Qualifying points change"
                disabled={isSubmitting}
                required
              />
            </div>
          )}
          <FormField
            name="reason"
            label={approving ? 'Approval reason' : 'Reason'}
            multiline
            disabled={isSubmitting}
            required
          />
          <FormField
            name="documentRef"
            label={approving ? 'Approval document code' : 'Document code'}
            disabled={isSubmitting}
            required
          />
          {errors.root?.server?.message && (
            <p role="alert" className="text-sm text-danger-700">
              {errors.root.server.message}
            </p>
          )}
        </form>
      </FormProvider>
    </Modal>
  );
}
