import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { Carrier } from '../types/carrier.types';
import { CarrierConnectionBadge } from './CarrierConnectionBadge';

interface CarrierDetailModalProps {
  open: boolean;
  onClose: () => void;
  carrier?: Carrier;
  onConfigure: (carrier: Carrier) => void;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-gray-500">{label}</span>
      <div className="text-right text-sm text-gray-800">{value}</div>
    </div>
  );
}

function SecretBadge({ label, saved }: { label: string; saved: boolean }) {
  return (
    <Badge variant={saved ? 'success' : 'default'}>
      {label}: {saved ? 'Đã lưu' : 'Chưa lưu'}
    </Badge>
  );
}

export function CarrierDetailModal({
  open,
  onClose,
  carrier,
  onConfigure,
}: CarrierDetailModalProps) {
  if (!carrier) {
    return null;
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={carrier.name}
      description={`Mã đối tác ${carrier.code}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={() => onConfigure(carrier)}>Cấu hình</Button>
        </>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge type="entity" status={carrier.status} />
          <Badge variant="info">{formatEnumLabel(carrier.providerType)}</Badge>
          <Badge variant={carrier.configEnabled ? 'success' : 'default'}>
            {carrier.configEnabled ? 'Đã bật cấu hình' : 'Đã tắt cấu hình'}
          </Badge>
          <CarrierConnectionBadge status={carrier.connectionStatus} />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900">Thông tin cấu hình</h3>
            <div className="mt-3 divide-y divide-gray-100">
              <DetailRow label="Mã" value={<span className="font-mono">{carrier.code}</span>} />
              <DetailRow label="Đối tác" value={formatEnumLabel(carrier.providerType)} />
              <DetailRow
                label="Địa chỉ máy chủ API"
                value={carrier.baseUrl ?? <span className="text-gray-300">-</span>}
              />
              <DetailRow
                label="Lần kiểm tra kết nối gần nhất"
                value={
                  carrier.lastHealthCheckAt
                    ? formatDateTime(carrier.lastHealthCheckAt)
                    : 'Chưa kiểm tra'
                }
              />
              <DetailRow label="Ngày tạo" value={formatDateTime(carrier.createdAt)} />
              <DetailRow label="Cập nhật lần cuối" value={formatDateTime(carrier.updatedAt)} />
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900">Thông tin xác thực đã lưu</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              <SecretBadge label="Khóa API" saved={carrier.hasApiKey} />
              <SecretBadge label="Khóa bí mật" saved={carrier.hasSecretKey} />
              <SecretBadge label="Khóa xác thực thông báo" saved={carrier.hasWebhookSecret} />
            </div>
            <p className="mt-3 text-xs text-gray-500">
              Mở cấu hình để thay thế thông tin xác thực đã lưu khi cần.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900">Trạng thái kết nối</h3>
            <div className="mt-3 space-y-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
                  Trạng thái
                </p>
                <div className="mt-1">
                  <CarrierConnectionBadge status={carrier.connectionStatus} />
                </div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
                  Lỗi gần nhất
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {carrier.lastHealthCheckError || 'Chưa ghi nhận lỗi từ đối tác'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900">Mô tả</h3>
            <p className="mt-3 text-sm text-gray-600">
              {carrier.description || 'Chưa có mô tả.'}
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
