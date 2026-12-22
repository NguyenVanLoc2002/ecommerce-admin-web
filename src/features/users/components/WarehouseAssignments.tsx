import { Drawer } from '@/shared/components/ui/Drawer';
import { useState, useRef } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError } from '@/shared/types/api.types';
import { useWarehouseAssignments } from '../hooks/useWarehouseAssignments';
import type { AssignmentChange } from '../services/staffPermissionService';

export function WarehouseAssignments({
  actor,
  id,
  canList,
}: {
  actor: string;
  id: string;
  canList: boolean;
}) {
  const { view, options, write } = useWarehouseAssignments(actor, id, canList);
  const [selecting, setSelecting] = useState(false);
  const [choice, select] = useState('');
  const [reason, note] = useState('');
  const [review, preview] = useState<AssignmentChange>();
  const locked = useRef(false);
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
    if (canList) void options.refetch();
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
  const candidates =
    canList && options.isSuccess ? options.data.filter((w) => w.status === 'ACTIVE') : [];
  const name = (key: string) => candidates.find((w) => w.id === key)?.name ?? key;
  const list = (keys: string[]) => keys.map(name).join(', ') || 'Chưa có kho';
  const available = [...new Set([...ids, ...candidates.map((w) => w.id)])];
  const valid = Boolean(
    version?.trim() && available.includes(choice) && reason.trim() && reason.trim().length <= 500,
  );
  const stale = review && (review.version !== version || !available.includes(review.warehouseId));
  const pending = write.isPending || view.isFetching || options.isFetching;
  async function save() {
    if (!review || pending || locked.current || stale || !valid) return;
    locked.current = true;
    try {
      await write.mutateAsync(review);
    } catch {
      /* Show only the safe state above. */
    } finally {
      reset();
      locked.current = false;
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-white p-4 text-sm [overflow-wrap:anywhere]">
      <h3 className="font-semibold">Phân công kho</h3>
      <p>
        {kind === 'STAFF_ACCESS' ? 'Phạm vi nhân viên' : 'Ủy quyền quản trị'} · {kind}
      </p>
      <p>Kho trong phạm vi nhìn thấy — {list(ids)}</p>
      <p>Phân công không thay đổi quyền GLOBAL. Truy cập từng kho còn phụ thuộc quyền nghiệp vụ.</p>
      {!canList && (
        <p>Chỉ có thể gỡ các kho được trả về. Chưa có danh sách kho được phép cấp thêm.</p>
      )}
      {options.isError && canList && (
        <p role="alert">
          Không tải được danh sách kho. <Button onClick={reload}>Tải lại</Button>
        </p>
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
          closeDisabled={write.isPending}
          onClose={() => preview(undefined)}
          footer={
            <>
              <Button
                variant="secondary"
                disabled={write.isPending}
                onClick={() => preview(undefined)}
              >
                Hủy
              </Button>
              {stale ? (
                <Button onClick={reload}>Tải lại phân công</Button>
              ) : (
                <Button
                  disabled={pending || !valid}
                  isLoading={write.isPending}
                  onClick={() => void save()}
                >
                  Xác nhận lưu
                </Button>
              )}
            </>
          }
        >
          {stale ? (
            <p role="alert">Dữ liệu đã thay đổi. Hãy tải lại.</p>
          ) : (
            <div className="space-y-3 [overflow-wrap:anywhere]">
              <strong>
                {review.assigned ? 'Gán' : 'Gỡ'} kho {name(choice)}
              </strong>
              <p>Trước (phạm vi nhìn thấy) — {list(ids)}</p>
              <p>
                Sau (phạm vi nhìn thấy) —{' '}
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
