import type { ReactNode } from 'react';
import { Badge } from '@/shared/components/ui/Badge';
import { SkeletonForm } from '@/shared/components/feedback';

export function IntegrationCard({
  title,
  description,
  badges,
  children,
}: {
  title: string;
  description: string;
  badges?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-gray-100 px-6 py-5 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <p className="mt-1 text-sm text-gray-500">{description}</p>
        </div>
        {badges && <div className="flex flex-wrap gap-2">{badges}</div>}
      </div>
      <div className="space-y-6 px-6 py-5">{children}</div>
    </section>
  );
}

export function IntegrationSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function IntegrationNotice({
  variant = 'info',
  children,
}: {
  variant?: 'info' | 'warning';
  children: ReactNode;
}) {
  return (
    <div
      className={[
        'rounded-xl border px-4 py-3 text-sm',
        variant === 'warning'
          ? 'border-warning-200 bg-warning-50 text-warning-900'
          : 'border-info-200 bg-info-50 text-info-900',
      ].join(' ')}
    >
      {children}
    </div>
  );
}

export function SecretStatusCard({
  label,
  configured,
}: {
  label: string;
  configured: boolean;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-800">{label}</p>
          <p className="mt-1 text-xs text-gray-500">Giao diện quản trị không hiển thị giá trị đã lưu.</p>
        </div>
        <Badge variant={configured ? 'success' : 'default'}>
          {configured ? 'Đã cấu hình' : 'Chưa cấu hình'}
        </Badge>
      </div>
    </div>
  );
}

export function ProviderStateBadges({
  enabled,
  managedInDatabase,
}: {
  enabled: boolean;
  managedInDatabase: boolean;
}) {
  return (
    <>
      <Badge variant={enabled ? 'success' : 'default'}>{enabled ? 'Đang bật' : 'Đang tắt'}</Badge>
      <Badge variant={managedInDatabase ? 'primary' : 'warning'}>
        {managedInDatabase ? 'Cấu hình trong cơ sở dữ liệu' : 'Dùng biến môi trường'}
      </Badge>
    </>
  );
}

export function PaymentConfigurationSummary({
  enabled,
  environment,
  connectTimeoutMs,
  readTimeoutMs,
  credentials,
  connections,
  settings,
  requirements,
}: {
  enabled: boolean;
  environment: string | null | undefined;
  connectTimeoutMs: number | null;
  readTimeoutMs: number | null;
  credentials: { label: string; configured: boolean }[];
  connections: { label: string; configured: boolean }[];
  settings: { label: string; value: string | number | null | undefined }[];
  requirements: { label: string; configured: boolean }[];
}) {
  const missing = [
    ...credentials,
    ...connections,
    ...requirements,
    { label: 'Môi trường', configured: Boolean(environment?.trim()) },
    { label: 'Thời gian chờ kết nối tối thiểu 30.000 ms', configured: (connectTimeoutMs ?? 0) >= 30_000 },
    { label: 'Thời gian chờ phản hồi tối thiểu 30.000 ms', configured: (readTimeoutMs ?? 0) >= 30_000 },
  ]
    .filter(({ configured }) => !configured)
    .map(({ label }) => label);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 rounded-xl border border-gray-200 p-4">
        <IntegrationSection title="Tổng quan cấu hình">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-gray-600">Môi trường</dt>
              <dd className="break-words font-medium">{environment || 'Chưa cấu hình'}</dd>
            </div>
            {[
              ...settings,
              { label: 'Thời gian chờ kết nối (ms)', value: connectTimeoutMs },
              { label: 'Thời gian chờ phản hồi (ms)', value: readTimeoutMs },
            ].map(({ label, value }) => (
              <div className="min-w-0" key={label}>
                <dt className="text-gray-600">{label}</dt>
                <dd className="break-words font-medium">{value === '' || value == null ? 'Chưa cấu hình' : value}</dd>
              </div>
            ))}
          </dl>
        </IntegrationSection>
      </div>
      <div className="min-w-0 rounded-xl border border-gray-200 p-4">
        <IntegrationSection title="Thông tin kết nối">
          <div className="space-y-2 text-sm">
            <Badge variant={enabled && !missing.length ? 'primary' : 'warning'}>
              {enabled && !missing.length ? 'Đủ mục cấu hình kiểm tra được' : 'Chưa sẵn sàng'}
            </Badge>
            {!enabled ? <p>Đối tác đang tắt.</p> : null}
            {missing.length ? <p>Thiếu hoặc không hợp lệ: {missing.join(', ')}.</p> : null}
            <p>Trạng thái kết nối: <span>Chưa xác minh</span></p>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {[...credentials, ...connections].map(({ label, configured }) => (
              <div className="min-w-0" key={label}>
                <dt className="text-gray-600">{label}</dt>
                <dd className="break-words font-medium">{configured ? 'Đã cấu hình' : 'Chưa cấu hình'}</dd>
              </div>
            ))}
          </dl>
        </IntegrationSection>
      </div>
    </div>
  );
}

export function IntegrationCardSkeleton() {
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="border-b border-gray-100 px-6 py-5">
        <div className="h-5 w-40 animate-pulse rounded bg-gray-200" />
        <div className="mt-2 h-4 w-72 animate-pulse rounded bg-gray-100" />
      </div>
      <div className="px-6 py-5">
        <SkeletonForm fields={8} />
      </div>
    </section>
  );
}
