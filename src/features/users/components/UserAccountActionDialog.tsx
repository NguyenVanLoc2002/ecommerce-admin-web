import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useId, useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { Textarea } from '@/shared/components/ui/Textarea';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useDeleteUser } from '../hooks/useDeleteUser';
import { useUpdateUser } from '../hooks/useUpdateUser';
import type { UserAccountAction } from '../hooks/useUserAccountActions';
import type { AdminUser } from '../types/user.types';

const reasonSchema = z.object({
  reason: z.string().trim().min(1, 'Nhập lý do.').max(500, 'Nhập tối đa 500 ký tự.'),
});

const ACTIONS = {
  lock: {
    label: 'Khóa tài khoản',
    impact: 'Tài khoản sẽ không thể đăng nhập cho đến khi được mở khóa.',
    success: 'Đã khóa tài khoản.',
  },
  unlock: {
    label: 'Mở khóa tài khoản',
    impact: 'Tài khoản sẽ có thể đăng nhập trở lại.',
    success: 'Đã mở khóa tài khoản.',
  },
  delete: {
    label: 'Xóa mềm tài khoản',
    impact: 'Tài khoản sẽ bị ẩn khỏi danh sách và không thể đăng nhập. Hồ sơ vẫn được giữ lại.',
    success: 'Đã xóa mềm tài khoản.',
  },
} as const;

interface UserAccountActionDialogProps {
  user: AdminUser;
  action: UserAccountAction;
  onClose: () => void;
}

export function UserAccountActionDialog({ user, action, onClose }: UserAccountActionDialogProps) {
  const formId = useId();
  const reasonId = useId();
  const sending = useRef(false);
  const updateUser = useUpdateUser(user.id);
  const deleteUser = useDeleteUser();
  const config = ACTIONS[action];
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof reasonSchema>>({
    resolver: zodResolver(reasonSchema),
    defaultValues: { reason: '' },
  });

  const close = () => {
    if (!sending.current) onClose();
  };

  const submit = handleSubmit(async ({ reason }) => {
    if (sending.current) return;
    sending.current = true;
    try {
      if (action === 'delete') {
        await deleteUser.mutateAsync({ id: user.id, reason });
      } else {
        await updateUser.mutateAsync({ status: action === 'lock' ? 'LOCKED' : 'ACTIVE', reason });
      }
      toast.success(config.success);
      onClose();
    } catch (error) {
      if (error instanceof AppError && error.code === 'VALIDATION_ERROR') {
        setError(
          'reason',
          {
            message:
              getAdminFieldErrorMessage(
                error.fieldErrors?.find(({ field }) => field === 'reason')?.message,
                'Lý do chưa hợp lệ. Hãy nhập tối đa 500 ký tự.',
              ),
          },
          { shouldFocus: true },
        );
      } else {
        setError('root', {
          message:
            getAdminErrorMessage(error, 'Không thể cập nhật tài khoản. Vui lòng thử lại.'),
        });
      }
    } finally {
      sending.current = false;
    }
  });

  return (
    <Modal
      open
      title={config.label}
      description={config.impact}
      onClose={close}
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={action === 'unlock' ? 'primary' : 'danger'}
            isLoading={isSubmitting}
          >
            {config.label}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="space-y-3">
        <p className="break-all text-sm font-medium text-gray-700">{user.email}</p>
        <div className="space-y-1.5">
          <label htmlFor={reasonId} className="text-sm font-medium text-gray-700">
            Lý do
          </label>
          <Textarea
            {...register('reason')}
            id={reasonId}
            rows={3}
            required
            maxLength={500}
            readOnly={isSubmitting}
            error={Boolean(errors.reason)}
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={errors.reason ? reasonId + '-error' : undefined}
          />
          {errors.reason && (
            <p id={reasonId + '-error'} role="alert" className="text-sm text-danger-700">
              {errors.reason.message}
            </p>
          )}
        </div>
        {errors.root?.message && (
          <p role="alert" className="text-sm text-danger-700">
            {errors.root.message}
          </p>
        )}
      </form>
    </Modal>
  );
}
