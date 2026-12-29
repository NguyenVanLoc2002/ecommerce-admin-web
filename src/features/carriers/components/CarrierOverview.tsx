import { formatDateTime } from '@/shared/utils/formatDate';
import { useAhamoveIntegration } from '../hooks/useAhamoveIntegration';
import type { Carrier } from '../types/carrier.types';
import { CarrierConnectionBadge } from './CarrierConnectionBadge';

function endpointOrigin(value: string | null) {
  if (!value) return 'Chưa cấu hình';
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
  } catch {
    // Never echo a malformed endpoint or credentials embedded in its URL.
  }
  return 'Địa chỉ không hợp lệ';
}

function Summary({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <dl className="mt-3 divide-y divide-slate-100">
        {rows.map(([key, value]) => (
          <div key={key} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
            <dt className="text-slate-500">{key}</dt>
            <dd className="min-w-0 font-medium text-slate-900 [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function AhamoveSummary({ id }: { id: string }) {
  const query = useAhamoveIntegration(id);
  if (query.isError)
    return (
      <p role="alert">
        Không thể tải thông tin báo giá.{' '}
        <button type="button" className="underline" onClick={() => void query.refetch()}>
          Thử lại
        </button>
      </p>
    );
  const data = query.data;
  if (!data)
    return (
      <p role="status">
        {query.isLoading ? 'Đang tải thông tin báo giá…' : 'Chưa có thông tin báo giá'}
      </p>
    );
  return (
    <Summary
      title="Dịch vụ AhaMove"
      rows={[
        ['Mã dịch vụ', data.defaultServiceCode || 'Chưa chọn'],
        ['Cách trả phí', data.defaultPaymentMethod || 'Chưa chọn'],
        ['Kho lấy hàng', data.pickupWarehouseId ? 'Đã chọn' : 'Chưa chọn'],
        [
          'Điều kiện báo giá',
          data.quoteReady == null ? 'Chưa có dữ liệu' : data.quoteReady ? 'Đã đủ' : 'Chưa đủ',
        ],
        [
          'Xác minh báo giá',
          data.quoteVerified == null
            ? 'Chưa có dữ liệu'
            : data.quoteVerified
              ? 'Đã xác minh'
              : 'Chưa xác minh',
        ],
      ]}
    />
  );
}

export function CarrierOverview({ carrier: c }: { carrier: Carrier }) {
  const saved = (value: boolean) => (value ? 'Đã lưu' : 'Chưa lưu');
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Summary
        title="Thông tin đối tác"
        rows={[
          ['Tên đối tác', c.name],
          ['Mã đối tác', c.code],
          ['Loại đối tác', c.providerType],
          ['Cập nhật lần cuối', formatDateTime(c.updatedAt)],
        ]}
      />
      <Summary
        title="Kết nối"
        rows={[
          [
            'Trạng thái',
            <CarrierConnectionBadge
              status={c.connectionStatus}
              hasConfiguration={c.configEnabled != null}
            />,
          ],
          [
            'Kiểm tra gần nhất',
            c.lastHealthCheckAt ? formatDateTime(c.lastHealthCheckAt) : 'Chưa kiểm tra',
          ],
          [
            'Lỗi gần nhất',
            c.lastHealthCheckError ? 'Có lỗi khi kiểm tra kết nối' : 'Chưa ghi nhận lỗi',
          ],
        ]}
      />
      <Summary
        title="Tóm tắt cấu hình"
        rows={[
          ['Máy chủ API', endpointOrigin(c.baseUrl)],
          ['Khóa API', saved(c.hasApiKey)],
          ['Khóa bí mật', saved(c.hasSecretKey)],
          ['Khóa xác thực thông báo', saved(c.hasWebhookSecret)],
        ]}
      />
      {c.providerType === 'AHAMOVE' && <AhamoveSummary key={c.id} id={c.id} />}
    </div>
  );
}
