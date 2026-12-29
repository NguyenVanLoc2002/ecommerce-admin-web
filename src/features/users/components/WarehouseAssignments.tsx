import { Drawer } from '@/shared/components/ui/Drawer';
import { useState, useRef } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError } from '@/shared/types/api.types';
import { useWarehouseAssignments } from '../hooks/useWarehouseAssignments';
import type { AssignmentChange } from '../services/staffPermissionService';

export function WarehouseAssignments({ actor, id }: { actor: string; id: string }) {
  const { view, write } = useWarehouseAssignments(actor, id);
  const [selecting, setSelecting] = useState(false);
  const [choice, select] = useState('');
  const [reason, note] = useState('');
  const [review, preview] = useState<AssignmentChange>();
  const locked = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const reset = () => {
    setSelecting(false);
    select('');
    note('');
    preview(undefined);
  };
  const reload = () => {
    reset();
    write.reset();
    void view.refetch();
  };
  if (view.isPending || (!view.isFetchedAfterMount && view.isFetching))
    return <p role="status">Đang tải phân công kho…</p>;
  if (view.isError || write.isError) {
    const error = view.error ?? write.error;
    const code = error instanceof AppError ? error.code : '';
    return (
      <div role="alert">
        {code === 'FORBIDDEN'
          ? 'Không có quyền quản lý phân công kho.'
          : code === 'CONCURRENT_MODIFICATION'
            ? 'Phân công đã thay đổi. Hãy tải lại trước khi xác nhận.'
            : 'Chưa xác minh được phân công. Kiểm tra lại dữ liệu trước khi tiếp tục.'}{' '}
        <Button variant="secondary" onClick={reload}>
          Tải lại phân công
        </Button>
      </div>
    );
  }
  const { warehouseIds: ids, version, kind } = view.data;
  const candidates = view.data.candidates ?? [];
  const name = (key: string) => candidates.find((w) => w.id === key)?.name ?? key;
  const list = (keys: string[]) => keys.map(name).join(', ') || 'Chưa có kho';
  const available = [...new Set([...ids, ...candidates.map((w) => w.id)])];
  const valid = Boolean(
    version?.trim() && available.includes(choice) && reason.trim() && reason.trim().length <= 500,
  );
  const stale = review && (review.version !== version || !available.includes(review.warehouseId));
  // The successful mutation can advance the cached revision before its related
  // invalidations finish. That is not a stale, unsubmitted review.
  const saving = submitting || write.isPending;
  const pending = saving || view.isFetching;
  async function save() {
    if (!review || pending || locked.current || stale || !valid) return;
    locked.current = true;
    setSubmitting(true);
    try {
      await write.mutateAsync(review);
    } catch {
      /* Show only the safe state above. */
    } finally {
      reset();
      setSubmitting(false);
      locked.current = false;
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-white p-4 text-sm [overflow-wrap:anywhere]">
      <h3 className="font-semibold">Phân công kho</h3>
      <p>
        {kind === 'STAFF_ACCESS' ? 'Phạm vi kho của nhân viên' : 'Phạm vi kho được ủy quyền quản trị'}
      </p>
      <p>Kho có thể truy cập — {list(ids)}</p>
      <p>Phân công xác định phạm vi theo kho. Quyền nghiệp vụ của tài khoản vẫn áp dụng tại từng kho.</p>
      {view.data.candidates === undefined && (
        <p>Chỉ có thể gỡ các kho được trả về. Chưa có danh sách kho được phép cấp thêm.</p>
      )}
      {!version?.trim() && <Button onClick={reload}>Thiếu phiên bản, tải lại</Button>}
      <Button
        disabled={pending || !version?.trim() || !available.length}
        onClick={() => setSelecting(true)}
      >
        Thay đổi phân công
      </Button>
      <Drawer title="Phân công kho" open={selecting && !review} onClose={reset} size="lg">
        <div className="space-y-4 [overflow-wrap:anywhere]">
          <p>Phạm vi hiện tại — {list(ids)}</p>
          <label className="block">
            Kho cần thay đổi
            <select
              className="mt-1 block w-full rounded-lg border p-2"
              value={choice}
              onChange={(e) => {
                select(e.target.value);
                write.reset();
              }}
              disabled={pending}
            >
              <option value="">Chọn kho</option>
              {available.map((key) => (
                <option key={key} value={key}>
                  {name(key)} · {ids.includes(key) ? 'Gỡ' : 'Gán'}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Lý do phân công
            <textarea
              className="mt-1 block w-full rounded-lg border p-2"
              maxLength={500}
              value={reason}
              onChange={(e) => note(e.target.value)}
              disabled={pending}
            />
          </label>
          <Button
            disabled={!valid || pending}
            onClick={() =>
              preview({
                warehouseId: choice,
                assigned: !ids.includes(choice),
                version,
                reason: reason.trim(),
              })
            }
          >
            Xem lại phân công
          </Button>
        </div>
      </Drawer>
      {write.isSuccess && <p role="status">Đã cập nhật phân công kho.</p>}
      {review && (
        <Modal
          open
          title="Xác nhận phân công kho"
          closeDisabled={saving}
          onClose={() => preview(undefined)}
          footer={
            <>
              <Button variant="secondary" disabled={saving} onClick={() => preview(undefined)}>
                Hủy
              </Button>
              {!saving && stale ? (
                <Button onClick={reload}>Tải lại phân công</Button>
              ) : (
                <Button disabled={pending || !valid} isLoading={saving} onClick={() => void save()}>
                  Xác nhận lưu
                </Button>
              )}
            </>
          }
        >
          {saving ? (
            <p role="status">Đang cập nhật phân công kho…</p>
          ) : stale ? (
            <p role="alert">Dữ liệu đã thay đổi. Hãy tải lại.</p>
          ) : (
            <div className="space-y-3 [overflow-wrap:anywhere]">
              <strong>
                {review.assigned ? 'Gán' : 'Gỡ'} kho {name(choice)}
              </strong>
              <p>Trước (phạm vi truy cập) — {list(ids)}</p>
              <p>
                Sau (phạm vi truy cập) —{' '}
                {list(review.assigned ? [...ids, choice] : ids.filter((key) => key !== choice))}
              </p>
              <p>Phiên bản {review.version}</p>
              <p>Lý do — {review.reason}</p>
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}
