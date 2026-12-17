import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { Select } from '@/shared/components/ui/Select';
import { AppError } from '@/shared/types/api.types';
import type { EntityStatus } from '@/shared/types/enums';

interface QuickEditRecord {
  name: string;
  status: EntityStatus;
  sortOrder?: number | null;
  writeVersion?: string;
}

export interface QuickEditChange {
  writeVersion: string;
  status?: EntityStatus;
  sortOrder?: number;
}

interface QuickEditPreviewProps {
  record: QuickEditRecord;
  resource: 'brand' | 'category';
  onSave: (change: QuickEditChange) => Promise<void>;
  onReadCurrent: () => Promise<QuickEditRecord>;
  onCancelAfterConflict?: () => void;
}

const STATUS_LABELS: Record<EntityStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
};
const STATUS_OPTIONS = Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }));

export function QuickEditPreview(props: QuickEditPreviewProps) {
  const { resource, record, onSave, onReadCurrent, onCancelAfterConflict } = props;
  const [snapshot, setSnapshot] = useState(record);
  const { name, status, writeVersion } = snapshot;
  const sortOrder = resource === 'category' ? snapshot.sortOrder : undefined;
  const [open, setOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<EntityStatus>(status);
  const [draftOrder, setDraftOrder] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const hadConflict = useRef(false);
  const busy = saving || refreshing;
  const statusField = useRef<HTMLSelectElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    if (reviewing) reviewHeading.current?.focus();
    else statusField.current?.focus();
  }, [open, reviewing]);

  const order = Number(draftOrder);
  const orderSet = draftOrder.trim() !== '';
  const orderValid =
    !orderSet || (Number.isInteger(order) && order >= -2147483648 && order <= 2147483647);
  const changesStatus = status !== draftStatus;
  const changesOrder = sortOrder !== undefined && orderSet && orderValid && order !== sortOrder;
  const canReview = orderValid && (changesStatus || changesOrder);

  function openPreview() {
    setSnapshot(record);
    setDraftStatus(record.status);
    setDraftOrder(resource === 'category' ? (record.sortOrder?.toString() ?? '') : '');
    setReviewing(false);
    hadConflict.current = false;
    setNeedsRefresh(false);
    setErrorMessage('');
    setOpen(true);
  }

  const close = () => {
    if (busy) return;
    setOpen(false);
    if (hadConflict.current) onCancelAfterConflict?.();
  };

  async function loadCurrent() {
    setRefreshing(true);
    try {
      const current = await onReadCurrent();
      setSnapshot(current);
      if (!changesStatus) setDraftStatus(current.status);
      if (!changesOrder) setDraftOrder(current.sortOrder?.toString() ?? '');
      setNeedsRefresh(false);
      setReviewing(false);
      setErrorMessage(
        'Bản ghi đã thay đổi. Kiểm tra dữ liệu mới nhất rồi xác nhận lại.',
      );
    } catch {
      setErrorMessage('Bản ghi đã thay đổi. Không tải được dữ liệu mới nhất.');
    } finally {
      setRefreshing(false);
    }
  }

  async function save() {
    if (busy || needsRefresh || !writeVersion || !canReview) return;
    setSaving(true);
    setErrorMessage('');
    try {
      await onSave({
        writeVersion,
        ...(changesStatus && { status: draftStatus }),
        ...(changesOrder && { sortOrder: order }),
      });
      setOpen(false);
    } catch (error) {
      if (error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION') {
        hadConflict.current = true;
        setNeedsRefresh(true);
        await loadCurrent();
      } else {
        setErrorMessage(error instanceof AppError ? error.message : 'Không lưu được thay đổi.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Sửa nhanh ${record.name}`}
        title="Sửa nhanh"
        onClick={openPreview}
      >
        <Pencil className="h-4 w-4" aria-hidden />
      </Button>
      <Modal
        open={open}
        onClose={close}
        title={`Sửa nhanh ${name}`}
        description={
          writeVersion
            ? 'Xem lại thay đổi trước khi lưu.'
            : 'Máy chủ chưa cung cấp phiên bản để lưu.'
        }
        size="sm"
        footer={
          reviewing ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setReviewing(false)}>
                Quay lại
              </Button>
              <Button
                isLoading={saving}
                disabled={!writeVersion || needsRefresh || busy}
                onClick={() => void save()}
              >
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" disabled={busy} onClick={close}>
                Hủy
              </Button>
              <Button
                disabled={!canReview || busy || needsRefresh}
                onClick={() => setReviewing(true)}
              >
                Xem lại thay đổi
              </Button>
            </>
          )
        }
      >
        {errorMessage && (
          <div className="mb-3 space-y-2 text-sm">
            <p role="alert">{errorMessage}</p>
            {needsRefresh ? (
              <Button
                variant="secondary"
                isLoading={refreshing}
                disabled={busy}
                onClick={() => void loadCurrent()}
              >
                Tải lại dữ liệu
              </Button>
            ) : (
              <p>
                Trạng thái hiện tại: {STATUS_LABELS[status]}.
                {resource === 'category' && ` Thứ tự hiện tại: ${sortOrder ?? 'Chưa đặt'}.`}
              </p>
            )}
          </div>
        )}
        {reviewing ? (
          <div className="space-y-3 text-sm">
            <h3 ref={reviewHeading} tabIndex={-1} className="font-medium">
              Thay đổi dự kiến
            </h3>
            {changesStatus && (
              <p>
                Trạng thái: {STATUS_LABELS[status]} → {STATUS_LABELS[draftStatus]}
              </p>
            )}
            {changesOrder && (
              <p>
                Thứ tự: {sortOrder ?? 'Chưa đặt'} → {order}
              </p>
            )}
            {resource === 'category' && changesStatus && (
              <p>
                Thay đổi trạng thái có thể ảnh hưởng cách khách hàng tìm đến danh mục con.
              </p>
            )}
            {changesOrder && (
              <p>
                Thay đổi thứ tự có thể đổi vị trí của danh mục trong cùng nhóm cha.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <label className="block space-y-1">
              <span>Trạng thái</span>
              <Select
                ref={statusField}
                options={STATUS_OPTIONS}
                value={draftStatus}
                onChange={(event) =>
                  setDraftStatus(event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE')
                }
              />
            </label>
            {sortOrder !== undefined && (
              <label className="block space-y-1">
                <span>Thứ tự</span>
                <Input
                  type="number"
                  step="1"
                  value={draftOrder}
                  placeholder={sortOrder == null ? 'Chưa đặt' : String(sortOrder)}
                  onChange={(event) => setDraftOrder(event.target.value)}
                  aria-invalid={!orderValid}
                />
                <span className="text-xs text-gray-500">
                  Để trống để giữ thứ tự hiện tại.
                </span>
              </label>
            )}
            {!orderValid && (
              <p role="alert">Nhập số nguyên từ −2147483648 đến 2147483647.</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
