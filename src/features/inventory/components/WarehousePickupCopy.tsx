import { useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { useWarehousePickupSource } from '../hooks/useWarehousePickupSource';
import type { Warehouse } from '../types/inventory.types';
import { warehouseFormDefaults } from '../utils/warehousePickup';

export function WarehousePickupCopy({
  warehouseId,
  disabled,
  onApply,
}: {
  warehouseId?: string;
  disabled: boolean;
  onApply: (source: Warehouse, keepContact: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [keepContact, setKeepContact] = useState(true);
  const [applying, setApplying] = useState(false);
  const [feedback, setFeedback] = useState('');
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const { sources, source } = useWarehousePickupSource(open, sourceId);
  const options = (sources.data ?? []).filter(({ id }) => id !== warehouseId);
  const preview =
    source.isSuccess && source.data.status === 'ACTIVE' && !source.data.isDeleted
      ? source.data
      : null;
  const snapshot = preview && warehouseFormDefaults(preview);

  async function applySnapshot() {
    if (!preview || applying || disabled) return;
    setApplying(true);
    setFeedback('');
    try {
      const latest = await source.refetch({ cancelRefetch: false });
      if (latest.isError || latest.data?.status !== 'ACTIVE' || latest.data.isDeleted) {
        setFeedback('Kho nguồn không khả dụng. Hãy chọn kho đang hoạt động khác hoặc thử lại.');
      } else if (latest.data.updatedAt !== preview.updatedAt) {
        setFeedback('Kho nguồn đã thay đổi. Hãy kiểm tra thông tin mới trước khi áp dụng.');
      } else if (!disabledRef.current) {
        onApply(latest.data, keepContact);
        setFeedback(
          'Đã sao chép thông tin lấy hàng vào biểu mẫu. Hãy lưu kho để giữ thông tin này.',
        );
        setOpen(false);
      }
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <Button
        type="button"
        variant="secondary"
        aria-expanded={open}
        disabled={disabled || applying}
        onClick={() => {
          setFeedback('');
          setOpen(!open);
        }}
      >
        Sao chép điểm lấy hàng từ kho khác
      </Button>
      {feedback && (
        <p role="status" className="text-sm text-gray-700">
          {feedback}
        </p>
      )}
      {open && (
        <fieldset
          disabled={disabled || applying}
          aria-label="Sao chép thông tin lấy hàng"
          className="min-w-0 space-y-3 rounded-md border p-4"
        >
          <label className="block text-sm">
            Kho nguồn
            <Select
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
                setFeedback('');
              }}
              placeholder="Chọn kho đang hoạt động"
              options={options.map(({ id, name, code }) => ({
                value: id,
                label: `${name} (${code})`,
              }))}
              disabled={!sources.isSuccess}
            />
          </label>
          {(sources.isLoading || source.isLoading) && (
            <p role="status">Đang tải thông tin lấy hàng…</p>
          )}
          {sources.isSuccess && options.length === 0 && (
            <p role="status">Không có kho khác đang hoạt động.</p>
          )}
          {sources.isError && (
            <>
              <p role="alert">Không thể tải danh sách kho.</p>
              <Button type="button" variant="secondary" onClick={() => void sources.refetch()}>
                Tải lại danh sách kho
              </Button>
            </>
          )}
          {(source.isError || (source.isSuccess && !preview)) && (
            <>
              <p role="alert">Kho nguồn không khả dụng hoặc đã ngừng hoạt động. Hãy chọn kho khác.</p>
              {source.isError && (
                <Button type="button" variant="secondary" onClick={() => void source.refetch()}>
                  Tải lại kho nguồn
                </Button>
              )}
            </>
          )}
          {snapshot && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={keepContact}
                  onChange={(event) => setKeepContact(event.target.checked)}
                />
                Giữ tên và số điện thoại liên hệ của kho này
              </label>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 break-words text-sm">
                <dt>Địa chỉ lấy hàng</dt>
                <dd>{snapshot.pickupAddress || 'Để trống'}</dd>
                <dt>Địa chỉ rút gọn</dt>
                <dd>{snapshot.pickupShortAddress || 'Để trống'}</dd>
                <dt>Tọa độ</dt>
                <dd>
                  {snapshot.pickupLat
                    ? `${snapshot.pickupLat}, ${snapshot.pickupLng} (xác nhận sau khi sao chép)`
                    : 'Để trống vì kho nguồn chưa có tọa độ'}
                </dd>
                <dt>Người liên hệ</dt>
                <dd>{keepContact ? 'Giữ nguyên' : snapshot.pickupContactName || 'Để trống'}</dd>
                <dt>Số điện thoại liên hệ</dt>
                <dd>{keepContact ? 'Giữ nguyên' : snapshot.pickupContactPhone || 'Để trống'}</dd>
              </dl>
              <Button
                type="button"
                variant="secondary"
                isLoading={applying}
                onClick={() => void applySnapshot()}
              >
                Áp dụng thông tin đã sao chép
              </Button>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
