import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { AppError } from '@/shared/types/api.types';
import { returnError } from './returnDisplay';
import { Button } from '@/shared/components/ui/Button';
import { useReturnDecision } from '../hooks/useReturnDecision';
import type { OrderReturn, ReturnDecision } from '../services/orderReturnService';

const schema = z.object({
  reason: z.string().trim().min(1, 'Nhập lý do.').max(1000),
  deliveredAt: z.string().optional(),
});

export function ReturnDecisionForm({ entry, onForbidden, onFailure }: {
  entry: OrderReturn; onForbidden: () => void; onFailure: (message: string) => void;
}) {
  const { register, handleSubmit, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  });
  const mutation = useReturnDecision(entry);
  const { confirm } = useConfirmDialog();
  const inFlight = useRef(false);
  const request = useRef<{ action: ReturnDecision; reason: string; key: string; deliveredAt?: string }>();
  const reasonId = `return-reason-${entry.id}`;

  async function submit(action: ReturnDecision, reason: string, localDeliveryTime?: string) {
    if (inFlight.current || mutation.isPending) return;
    clearErrors('deliveredAt');
    onFailure('');
    let deliveredAt: string | undefined;
    if (action === 'verify-delivery') {
      const value = localDeliveryTime ?? '';
      // The input is explicitly Vietnam time; Backend uses UTC LocalDateTime.
      const delivery = new Date(value ? `${value}+07:00` : '');
      if (Number.isNaN(delivery.getTime()) || delivery.getTime() > Date.now()) {
        setError('deliveredAt', { message: 'Nhập ngày và giờ giao trong quá khứ.' }, { shouldFocus: true });
        return;
      }
      deliveredAt = delivery.toISOString().slice(0, -1);
    }
    inFlight.current = true;
    try {
      const label = action === 'approve' ? 'Duyệt yêu cầu đổi trả'
        : action === 'reject' ? 'Từ chối yêu cầu đổi trả' : 'Xác minh đã giao';
      const accepted = await confirm({ title: `${label}?`, description: reason,
        confirmLabel: 'Xác nhận', variant: action === 'reject' ? 'destructive' : 'default' });
      if (!accepted) return;
      if (request.current?.action !== action || request.current.reason !== reason || request.current.deliveredAt !== deliveredAt) {
        request.current = { action, reason, key: crypto.randomUUID(), deliveredAt };
      }
      await mutation.mutateAsync(request.current).catch((error: unknown) => {
        onFailure(returnError(error));
        if (error instanceof AppError && error.code === 'FORBIDDEN') onForbidden();
      });
    } finally { inFlight.current = false; }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={reasonId}>Lý do xử lý</label>
      <textarea
        id={reasonId}
        className="w-full rounded-md border border-gray-300 p-2"
        maxLength={1000}
        disabled={isSubmitting || mutation.isPending}
        aria-invalid={Boolean(errors.reason)}
        aria-describedby={errors.reason ? `${reasonId}-error` : undefined}
        {...register('reason')}
      />
      {errors.reason && <p id={`${reasonId}-error`} role="alert">{errors.reason.message}</p>}
      {entry.status === 'PENDING_DELIVERY_VERIFICATION' && (
        <div>
          <label className="block text-sm font-medium" htmlFor={`${reasonId}-date`}>Đã giao lúc (giờ Việt Nam)</label>
          <input id={`${reasonId}-date`} type="datetime-local" className="max-w-full rounded border p-2"
            disabled={isSubmitting || mutation.isPending} aria-invalid={Boolean(errors.deliveredAt)}
            aria-describedby={errors.deliveredAt ? `${reasonId}-date-error` : undefined} {...register('deliveredAt')} />
          {errors.deliveredAt && <p id={`${reasonId}-date-error`} role="alert">{errors.deliveredAt.message}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {entry.status === 'PENDING_DELIVERY_VERIFICATION' && (
          <Button disabled={isSubmitting || mutation.isPending} onClick={() => {
            void handleSubmit(({ reason, deliveredAt }) => submit('verify-delivery', reason, deliveredAt))();
          }}>Xác minh đã giao</Button>
        )}
        {entry.status === 'REQUESTED' && (
          <Button disabled={isSubmitting || mutation.isPending} onClick={() => {
            void handleSubmit(({ reason }) => submit('approve', reason))();
          }}>Duyệt đổi trả</Button>
        )}
        <Button variant="secondary" disabled={isSubmitting || mutation.isPending} onClick={() => {
          void handleSubmit(({ reason }) => submit('reject', reason))();
        }}>Từ chối đổi trả</Button>
      </div>
      {mutation.isPending && <p role="status">Đang ghi quyết định…</p>}
    </div>
  );
}
