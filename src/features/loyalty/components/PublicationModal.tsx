import { Button, Modal } from '@/shared/components/ui';
import { toast } from '@/shared/stores/uiStore';
import { useLoyaltyMutation } from '../hooks/useLoyalty';
import { backendCode, forbidden, loyaltyErrorText } from '../lib/loyaltyModel';
import { loyaltyService } from '../services/loyaltyService';
import type { Program, Publication, Reward } from '../types/loyalty.types';

export function PublicationModal({ kind, record, close, refresh }: {
  kind: 'program' | 'reward'; record: Program | Reward; close: () => void; refresh: () => void;
}) {
  const write = useLoyaltyMutation<Publication, Program | Reward>(
    `${kind}:${record.id}:publication`,
    (body, key) => kind === 'program' ? loyaltyService.publishProgram(record.id, body, key) : loyaltyService.publishReward(record.id, body, key),
  );
  const blocked = forbidden(write.error) || backendCode(write.error) === 'CONCURRENT_MODIFICATION';
  const title = record.published ? 'Ngừng công bố' : 'Xác nhận công bố';
  const submit = async () => {
    if (blocked || write.isPending) return;
    try {
      const updated = await write.mutateAsync({ published: !record.published, version: record.version });
      toast.success(updated.published ? 'Đã công bố.' : 'Đã ngừng công bố.');
      close();
    } catch { /* keep the original version and key for reconciliation */ }
  };
  return (
    <Modal open onClose={close} closeDisabled={write.isPending} title={title} footer={<>
      <Button variant="secondary" disabled={write.isPending} onClick={close}>Đóng</Button>
      {blocked
        ? <Button onClick={() => { refresh(); close(); }}>Tải lại danh mục</Button>
        : <Button disabled={write.isPending} onClick={() => void submit()}>
          {write.isPending ? 'Đang gửi…' : write.isError ? 'Kiểm tra lại yêu cầu' : title}
        </Button>}
    </>}>
      <p className="break-words text-sm font-semibold text-ink">{record.name}</p>
      <p className="mt-2 text-sm text-muted">Không thay đổi thông tin đã lưu của các lượt đổi trước đây.</p>
      {write.isError && <p className="mt-3 text-sm text-danger-700" role="alert">{loyaltyErrorText(write.error)}</p>}
    </Modal>
  );
}
