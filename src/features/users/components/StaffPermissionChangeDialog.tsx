import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useId, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import { Modal } from '@/shared/components/ui/Modal';
import { Textarea } from '@/shared/components/ui/Textarea';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import {
  usePreviewStaffPermissionChange,
  useSaveStaffPermissions,
} from '../hooks/useStaffPermissions';
import { ASSIGNABLE_ROLE_VALUES } from '../schemas/userSchema';
import {
  overrideLabels,
  type OverrideMode,
  type PermissionDecision,
  type StaffOverridePreview,
  type StaffPermissions,
  type StaffRolePreview,
} from '../types/staffPermission.types';
import { StaffPermissionName } from './StaffPermissionName';
import { PermissionResult, PermissionSource } from './StaffPermissionDecision';

const schema = z.object({
  roles: z.array(z.enum(ASSIGNABLE_ROLE_VALUES)),
  reason: z.string().trim().min(1, 'Nhập lý do.').max(500, 'Nhập tối đa 500 ký tự.'),
});

export type PermissionChange =
  | { kind: 'roles' }
  | { kind: 'override'; row: PermissionDecision; mode: OverrideMode };

type ReviewedChange =
  | { kind: 'roles'; result: StaffRolePreview }
  | { kind: 'override'; result: StaffOverridePreview };

interface StaffPermissionChangeDialogProps {
  change: PermissionChange;
  snapshot: StaffPermissions;
  onClose: () => void;
  onReload: () => Promise<void>;
}

export function StaffPermissionChangeDialog({
  change,
  snapshot,
  onClose,
  onReload,
}: StaffPermissionChangeDialogProps) {
  const formId = useId();
  const reasonId = useId();
  const inFlight = useRef(false);
  const [preview, setPreview] = useState<ReviewedChange>();
  const [conflict, setConflict] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const prepare = usePreviewStaffPermissionChange(snapshot.userId);
  const save = useSaveStaffPermissions(snapshot.userId);
  const currentRoles = ASSIGNABLE_ROLE_VALUES.filter((role) => snapshot.roles.includes(role));
  const {
    register,
    control,
    getValues,
    setError,
    clearErrors,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { roles: currentRoles, reason: '' },
  });
  const choosingRoles = change.kind === 'roles' && !preview;
  const busy = prepare.isPending || isSubmitting || save.isPending;

  function showError(error: unknown) {
    if (error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION') {
      setConflict(true);
    } else if (error instanceof AppError && error.code === 'FORBIDDEN') {
      setForbidden(true);
      setError('root', { message: getAdminErrorMessage(error, 'Máy chủ từ chối thay đổi này.') });
    } else if (
      error instanceof AppError &&
      error.fieldErrors?.some(({ field }) => field === 'reason')
    ) {
      setError('reason', {
        message: getAdminFieldErrorMessage(
          error.fieldErrors.find(({ field }) => field === 'reason')?.message,
          'Lý do chưa hợp lệ. Hãy nhập tối đa 500 ký tự.',
        ),
      });
    } else {
      setError('root', {
        message:
          getAdminErrorMessage(error, 'Không thể xử lý thay đổi. Vui lòng thử lại.'),
      });
    }
  }

  async function reviewChange() {
    if (inFlight.current || conflict || forbidden) return;
    clearErrors();
    const roles = getValues('roles');
    if (change.kind === 'roles') {
      if (!roles.length) {
        setError('roles', { message: 'Chọn ít nhất một vai trò.' });
        return;
      }
      if (
        roles.length === currentRoles.length &&
        roles.every((role) => currentRoles.includes(role))
      ) {
        setError('roles', { message: 'Chọn tổ hợp vai trò khác.' });
        return;
      }
    }
    inFlight.current = true;
    try {
      const result = await prepare.mutateAsync(
        change.kind === 'roles'
          ? { kind: 'roles', roles }
          : {
              kind: 'override',
              code: change.row.code,
              mode: change.mode,
              version: snapshot.version,
            },
      );
      if (result.result.version !== snapshot.version) {
        setConflict(true);
      } else {
        setPreview(result);
      }
    } catch (error) {
      showError(error);
    } finally {
      inFlight.current = false;
    }
  }

  const submit = handleSubmit(async ({ roles, reason }) => {
    if (inFlight.current || conflict || forbidden || !preview) return;
    inFlight.current = true;
    clearErrors('root');
    try {
      if (change.kind === 'override') {
        await save.mutateAsync({
          code: change.row.code,
          mode: change.mode,
          version: preview.result.version,
          reason,
        });
      } else {
        await save.mutateAsync({ roles, reason, permissionVersion: preview.result.version });
      }
      toast.success(
        change.kind === 'override' ? 'Đã cập nhật ghi đè quyền.' : 'Đã cập nhật vai trò nhân viên.',
      );
      onClose();
    } catch (error) {
      showError(error);
    } finally {
      inFlight.current = false;
    }
  });

  function close() {
    if (!inFlight.current && !busy) onClose();
  }

  return (
    <Modal
      open
      title={
        change.kind === 'override'
          ? 'Xem lại ghi đè quyền'
          : choosingRoles
            ? 'Sửa vai trò nhân viên'
            : 'Xem lại thay đổi vai trò'
      }
      onClose={close}
      closeOnBackdropClick={false}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Hủy
          </Button>
          {conflict || forbidden ? (
            <Button onClick={() => void onReload()}>Tải lại quyền</Button>
          ) : (
            <Button type="submit" form={formId} isLoading={busy}>
              {preview
                ? 'Lưu thay đổi'
                : choosingRoles
                  ? 'Xem trước thay đổi vai trò'
                  : 'Xem trước ghi đè'}
            </Button>
          )}
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void (preview ? submit(event) : reviewChange());
        }}
      >
        {choosingRoles && (
          <Controller
            control={control}
            name="roles"
            render={({ field }) => (
              <fieldset className="space-y-2" disabled={busy || conflict || forbidden}>
                <legend className="mb-2 text-sm font-medium text-gray-700">Vai trò hệ thống</legend>
                {ASSIGNABLE_ROLE_VALUES.map((role) => (
                  <Checkbox
                    key={role}
                    label={formatEnumLabel(role)}
                    checked={field.value.includes(role)}
                    onChange={(checked) => {
                      field.onChange(
                        checked
                          ? [...field.value, role]
                          : field.value.filter((value) => value !== role),
                      );
                    }}
                  />
                ))}
              </fieldset>
            )}
          />
        )}
        {preview?.kind === 'roles' && (
          <RolePreview
            preview={preview.result}
            beforeRoles={snapshot.roles}
            afterRoles={getValues('roles')}
          />
        )}
        {change.kind === 'override' && !preview && (
          <div className="space-y-2 text-sm text-gray-700">
            <StaffPermissionName code={change.row.code} showDescription />
            <p>
              Thiết lập riêng: {overrideLabels[change.row.override ?? 'INHERIT']} →{' '}
              {overrideLabels[change.mode]}
            </p>
          </div>
        )}
        {preview?.kind === 'override' && (
          <div className="space-y-2 text-sm text-gray-700">
            <PermissionDiff changes={[preview.result]} />
            {preview.result.after.reviewRequired && (
              <p className="rounded-md bg-warning-50 p-3 text-warning-800">
                Cần xem xét thiết lập quyền này.
              </p>
            )}
          </div>
        )}
        {preview && (
          <div className="space-y-1.5">
            <label htmlFor={reasonId} className="text-sm font-medium text-gray-700">
              Lý do
            </label>
            <Textarea
              {...register('reason')}
              id={reasonId}
              required
              rows={3}
              maxLength={500}
              readOnly={busy || conflict || forbidden}
              error={Boolean(errors.reason)}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby={errors.reason ? `${reasonId}-error` : undefined}
            />
            {errors.reason?.message && (
              <p id={`${reasonId}-error`} role="alert" className="text-sm text-danger-700">
                {errors.reason.message}
              </p>
            )}
          </div>
        )}
        {(errors.roles?.message || errors.root?.message || conflict) && (
          <p role="alert" className="text-sm text-danger-700">
            {conflict
              ? 'Phân quyền đã thay đổi. Tải lại và xem quyền mới trước khi thử lại.'
              : (errors.roles?.message ?? errors.root?.message)}
          </p>
        )}
      </form>
    </Modal>
  );
}

function RolePreview({
  preview,
  beforeRoles,
  afterRoles,
}: {
  preview: StaffRolePreview;
  beforeRoles: string[];
  afterRoles: string[];
}) {
  return (
    <div className="space-y-3 text-sm text-gray-700">
      <p>Vai trò hiện tại — {beforeRoles.map((role) => formatEnumLabel(role)).join(', ')}</p>
      <p>Vai trò sau thay đổi — {afterRoles.map((role) => formatEnumLabel(role)).join(', ')}</p>
      {preview.reviewRequired.length > 0 && (
        <div className="rounded-md bg-warning-50 p-3 text-warning-800">
          <h3 className="font-medium">Thiết lập quyền cần xem xét</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {preview.reviewRequired.map((code) => (
              <li key={code}><StaffPermissionName code={code} /></li>
            ))}
          </ul>
        </div>
      )}
      <PermissionDiff changes={preview.changes} />
    </div>
  );
}

function PermissionDiff({ changes }: { changes: StaffRolePreview['changes'] }) {
  if (!changes.length) return <p>Bản xem trước chưa có thay đổi quyền.</p>;
  return (
    <div className="overflow-x-auto rounded-md border border-gray-200">
      <table className="w-full text-left" aria-label="Thay đổi quyền">
        <thead className="bg-gray-50">
          <tr>
            <th scope="col" className="p-2 font-medium">
              Quyền
            </th>
            <th scope="col" className="p-2 font-medium">
              Trước
            </th>
            <th scope="col" className="p-2 font-medium">
              Sau
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {changes.map(({ before, after }) => (
            <tr key={after.code}>
              <th scope="row" className="p-2 align-top">
                <StaffPermissionName code={after.code} />
              </th>
              {[before, after].map((row, index) => (
                <td key={index} className="p-2 align-top">
                  <PermissionResult allowed={row.allowed} />
                  <PermissionSource decision={row} />
                  <p className="text-xs text-gray-500">
                    Thiết lập riêng: {overrideLabels[row.override ?? 'INHERIT']}
                  </p>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
