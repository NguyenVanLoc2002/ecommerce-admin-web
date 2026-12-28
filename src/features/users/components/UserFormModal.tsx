import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useId, useRef } from 'react';
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  type FieldValues,
  type Path,
  type UseFormSetError,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormField } from '@/shared/components/form/FormField';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import { Modal } from '@/shared/components/ui/Modal';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { useCreateUser } from '../hooks/useCreateUser';
import { useUpdateUser } from '../hooks/useUpdateUser';
import {
  ASSIGNABLE_ROLE_VALUES,
  createUserSchema,
  updateUserSchema,
  type CreateUserFormValues,
  type UpdateUserFormValues,
} from '../schemas/userSchema';
import type { AdminUser } from '../types/user.types';

interface UserFormModalProps {
  onClose: () => void;
  user?: AdminUser;
}

function showSaveError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  readField: (field: string) => Path<T> | undefined,
) {
  if (!(error instanceof AppError)) {
    toast.error('Không thể lưu tài khoản nhân viên.');
    return;
  }

  let hasFieldError = false;
  for (const { field, message } of error.fieldErrors ?? []) {
    const name = readField(field);
    if (name) {
      setError(name, { message: getAdminFieldErrorMessage(message) });
      hasFieldError = true;
    }
  }

  const duplicateField =
    error.code === 'EMAIL_ALREADY_EXISTS'
      ? 'email'
      : error.code === 'PHONE_ALREADY_EXISTS'
        ? 'phoneNumber'
        : undefined;
  const name = duplicateField && readField(duplicateField);
  if (name) {
    setError(name, { message: getAdminErrorMessage(error, 'Giá trị này đã được sử dụng.') });
  } else if (!hasFieldError) {
    toast.error(getAdminErrorMessage(error, 'Không thể lưu tài khoản nhân viên.'));
  }
}

export function UserFormModal({ onClose, user }: UserFormModalProps) {
  const formId = useId();
  const submitting = useRef(false);
  const isEditMode = Boolean(user);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser(user?.id);

  const createForm = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { email: '', password: '', firstName: '', roles: ['STAFF'] },
  });
  const updateForm = useForm<UpdateUserFormValues>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      phoneNumber: user?.phoneNumber ?? '',
    },
  });

  const form = isEditMode ? updateForm : createForm;
  const { isDirty, isSubmitting } = form.formState;
  const { dirtyFields, defaultValues } = updateForm.formState;
  useBeforeUnload(isDirty);

  const handleCreate = createForm.handleSubmit(async (values) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await createUser.mutateAsync(values);
      toast.success('Đã tạo tài khoản nhân viên.');
      onClose();
    } catch (error) {
      showSaveError(error, createForm.setError, (field) => {
        const parsed = createUserSchema.keyof().safeParse(field);
        return parsed.success ? parsed.data : undefined;
      });
    } finally {
      submitting.current = false;
    }
  });

  const handleUpdate = updateForm.handleSubmit(async (values) => {
    if (submitting.current) return;

    if (dirtyFields.phoneNumber && defaultValues?.phoneNumber && !values.phoneNumber) {
      updateForm.setError(
        'phoneNumber',
        { message: 'Nhập số điện thoại mới.' },
        { shouldFocus: true },
      );
      return;
    }

    const firstName = values.firstName;
    const lastName = values.lastName ?? '';
    const phoneNumber = values.phoneNumber;
    const payload = {
      ...(dirtyFields.firstName && firstName !== defaultValues?.firstName?.trim() && { firstName }),
      ...(dirtyFields.lastName && lastName !== defaultValues?.lastName?.trim() && { lastName }),
      ...(dirtyFields.phoneNumber &&
        phoneNumber &&
        phoneNumber !== defaultValues?.phoneNumber?.trim() && { phoneNumber }),
    };
    if (!Object.keys(payload).length) {
      onClose();
      return;
    }

    submitting.current = true;
    try {
      await updateUser.mutateAsync(payload);
      toast.success('Đã cập nhật hồ sơ nhân viên.');
      onClose();
    } catch (error) {
      showSaveError(error, updateForm.setError, (field) => {
        const parsed = updateUserSchema.keyof().safeParse(field);
        return parsed.success ? parsed.data : undefined;
      });
    } finally {
      submitting.current = false;
    }
  });

  const handleClose = () => {
    if (!isSubmitting && !submitting.current) onClose();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title={isEditMode ? 'Sửa hồ sơ nhân viên' : 'Thêm nhân viên'}
      description={isEditMode ? undefined : 'Tạo tài khoản nhân viên và chọn vai trò hệ thống.'}
      size="lg"
      closeOnBackdropClick={!isSubmitting && !isDirty}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            form={formId}
            size="sm"
            isLoading={isSubmitting}
            disabled={isSubmitting || (isEditMode && !isDirty)}
          >
            {isEditMode ? 'Lưu thay đổi' : 'Tạo nhân viên'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => void (isEditMode ? handleUpdate(event) : handleCreate(event))}
      >
        {isEditMode ? (
          <FormProvider {...updateForm}>
            <UserFormFields isEditMode isSubmitting={isSubmitting} />
          </FormProvider>
        ) : (
          <FormProvider {...createForm}>
            <UserFormFields isEditMode={false} isSubmitting={isSubmitting} />
          </FormProvider>
        )}
      </form>
    </Modal>
  );
}

function UserFormFields({
  isEditMode,
  isSubmitting,
}: {
  isEditMode: boolean;
  isSubmitting: boolean;
}) {
  const { control } = useFormContext<CreateUserFormValues>();
  return (
    <div className="space-y-4">
      {!isEditMode && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            name="email"
            label="Email"
            required
            placeholder="nhanvien@example.test"
            autoComplete="email"
            disabled={isSubmitting}
          />
          <FormField
            name="password"
            label="Mật khẩu"
            type="password"
            required
            placeholder="Nhập mật khẩu an toàn"
            hint="Từ 8 đến 64 ký tự, gồm chữ hoa, chữ thường và chữ số."
            autoComplete="new-password"
            disabled={isSubmitting}
          />
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField
          name="firstName"
          label="Tên"
          required
          placeholder="Tên"
          autoComplete="given-name"
          disabled={isSubmitting}
        />
        <FormField
          name="lastName"
          label="Họ"
          placeholder="Họ"
          autoComplete="family-name"
          disabled={isSubmitting}
        />
        <FormField
          name="phoneNumber"
          label="Điện thoại"
          type="tel"
          placeholder="0912345678 hoặc +84912345678"
          autoComplete="tel"
          disabled={isSubmitting}
        />
      </div>
      {!isEditMode && (
        <Controller
          control={control}
          name="roles"
          render={({ field, fieldState }) => (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium text-gray-700">
                Vai trò<span className="ml-0.5 text-danger-500">*</span>
              </legend>
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3 md:grid-cols-3">
                {ASSIGNABLE_ROLE_VALUES.map((role) => (
                  <Checkbox
                    key={role}
                    checked={field.value.includes(role)}
                    onChange={(checked) =>
                      field.onChange(
                        checked
                          ? [...field.value, role]
                          : field.value.filter((value) => value !== role),
                      )
                    }
                    disabled={isSubmitting}
                    label={formatEnumLabel(role)}
                  />
                ))}
              </div>
              <p className={fieldState.error ? 'text-xs text-danger-600' : 'text-xs text-gray-500'}>
                {fieldState.error?.message ?? 'Chọn ít nhất một vai trò cho tài khoản.'}
              </p>
            </fieldset>
          )}
        />
      )}
    </div>
  );
}
