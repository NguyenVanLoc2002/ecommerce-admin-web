import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { Textarea } from '@/shared/components/ui/Textarea';
import { rejectReviewSchema, type RejectReviewFormValues } from '../schemas/rejectReviewSchema';

interface ReviewRejectFormProps {
  isPending: boolean;
  serverError?: string;
  onReject: (note: string) => void;
  onCancel: () => void;
}

export function ReviewRejectForm({
  isPending,
  serverError,
  onReject,
  onCancel,
}: ReviewRejectFormProps) {
  const reasonId = useId();
  const {
    register,
    clearErrors,
    handleSubmit,
    setError,
    setFocus,
    watch,
    formState: { errors },
  } = useForm<RejectReviewFormValues>({
    resolver: zodResolver(rejectReviewSchema),
    defaultValues: { adminNote: '' },
  });
  const note = watch('adminNote');
  const registration = register('adminNote');

  useEffect(() => {
    if (serverError)
      setError('adminNote', { type: 'server', message: serverError }, { shouldFocus: true });
  }, [serverError, setError]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setFocus('adminNote'));
    return () => cancelAnimationFrame(frame);
  }, [setFocus]);

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => void handleSubmit(({ adminNote }) => onReject(adminNote))(event)}
    >
      <div className="space-y-1.5">
        <label htmlFor={reasonId} className="text-sm font-medium text-gray-700">
          Lý do từ chối <span className="text-danger-500">*</span>
        </label>
        <Textarea
          {...registration}
          onChange={(event) => {
            if (errors.adminNote?.type === 'server') clearErrors('adminNote');
            void registration.onChange(event);
          }}
          id={reasonId}
          aria-describedby={`${reasonId}-hint`}
          aria-invalid={Boolean(errors.adminNote)}
          placeholder="Mô tả lý do đánh giá không đáp ứng quy định…"
          rows={4}
          error={Boolean(errors.adminNote)}
          readOnly={isPending}
          maxLength={500}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p
            id={`${reasonId}-hint`}
            className={errors.adminNote ? 'text-danger-600' : 'text-gray-500'}
          >
            {errors.adminNote?.message ?? 'Tối thiểu 10 ký tự'}
          </p>
          <p className="tabular-nums text-gray-500">{note.length} / 500</p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={isPending}>
          Hủy
        </Button>
        <Button
          type="submit"
          variant="danger"
          size="sm"
          disabled={note.trim().length < 10 || isPending}
          isLoading={isPending}
        >
          Xác nhận từ chối
        </Button>
      </div>
    </form>
  );
}
