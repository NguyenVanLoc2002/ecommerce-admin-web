import { useState } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { AppError } from '@/shared/types/api.types';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { routes } from '@/constants/routes';
import { loginSchema, type LoginFormValues } from '../schemas/loginSchema';
import { useLogin } from '../hooks/useLogin';

export function LoginForm() {
  const login = useLogin();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const rootError = form.formState.errors.root?.message;

  const onSubmit = async (values: LoginFormValues) => {
    form.clearErrors('root');
    try {
      await login.mutateAsync(values);
      const redirect = searchParams.get('redirect');
      navigate(redirect ?? routes.dashboard, { replace: true });
    } catch (error) {
      const code = error instanceof AppError ? error.code : undefined;
      const message = code === 'INVALID_CREDENTIALS'
        ? 'Email hoặc mật khẩu không đúng.'
        : code === 'ACCOUNT_DISABLED'
          ? 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ bộ phận hỗ trợ.'
          : 'Không thể đăng nhập. Vui lòng thử lại.';
      form.setError('root', { message });
    }
  };

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit(onSubmit)(event);
        }}
        noValidate
        className="space-y-5"
      >
        <FormField
          name="email"
          label="Địa chỉ email"
          type="email"
          placeholder="nhanvien@example.test"
          required
          disabled={login.isPending}
          autoComplete="email"
        />

        <FormField
          name="password"
          label="Mật khẩu"
          type={showPassword ? 'text' : 'password'}
          placeholder="••••••••"
          required
          disabled={login.isPending}
          autoComplete="current-password"
          rightIcon={
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((v) => !v)}
              className="pointer-events-auto text-gray-400 hover:text-gray-600"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />

        {rootError && (
          <p role="alert" className="text-sm font-medium text-danger-600">
            {rootError}
          </p>
        )}

        <Button
          type="submit"
          className="w-full"
          isLoading={login.isPending}
          size="lg"
        >
          {login.isPending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>
    </FormProvider>
  );
}
