import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MoreHorizontal, Pencil, ReceiptText, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { Modal } from '@/shared/components/ui/Modal';
import { toast } from '@/shared/stores/uiStore';
import { routes } from '@/constants/routes';
import type { Voucher } from '../types/voucher.types';
import { useDeleteVoucher } from '../hooks/useDeleteVoucher';
import { classifyVoucherWriteError, voucherWriteMessages } from '../lib/voucherModel';

interface VoucherRowActionsProps {
  voucher: Voucher;
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
  onReconcile: () => Promise<boolean>;
  onDeleted: (id: string) => void;
}

export function VoucherRowActions({ voucher, canWrite, recheckWrite, onReconcile, onDeleted }: VoucherRowActionsProps) {
  const navigate = useNavigate();
  const anchor = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<keyof typeof voucherWriteMessages>();
  const remove = useDeleteVoucher();
  const itemClass = 'flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-gray-50 focus-visible:bg-primary-50';

  const handleDelete = async () => {
    if (!canWrite || busy.current || issue) return;
    busy.current = true;
    setPending(true);
    try {
      if (!await recheckWrite()) {
        setIssue('forbidden');
        return;
      }
      await remove.mutateAsync(voucher.id);
      setDeleting(false);
      onDeleted(voucher.id);
      toast.success('Đã xóa mã giảm giá.');
    } catch (error) {
      setIssue(classifyVoucherWriteError(error));
    } finally {
      setPending(false);
      busy.current = false;
    }
  };

  return (
    <>
      <Button ref={anchor} variant="ghost" size="icon-sm" type="button" onClick={() => setOpen(!open)}
        data-voucher-action={voucher.id}
        aria-label={`Thao tác mã giảm giá ${voucher.code}`} aria-haspopup="menu" aria-expanded={open}>
        <MoreHorizontal className="size-4" aria-hidden />
      </Button>
      <DropdownMenu open={open} anchorRef={anchor} onClose={() => setOpen(false)}>
        <button type="button" className={itemClass} onClick={() => { setOpen(false); navigate(routes.vouchers.usages(voucher.id)); }}>
          <ReceiptText className="size-4" aria-hidden /> Lượt sử dụng
        </button>
        {canWrite && <button type="button" className={itemClass} onClick={() => { setOpen(false); navigate(routes.vouchers.edit(voucher.id)); }}>
          <Pencil className="size-4" aria-hidden /> Chỉnh sửa
        </button>}
        {canWrite && <button type="button" className={`${itemClass} text-danger-700`} onClick={() => { setOpen(false); setDeleting(true); }}>
          <Trash2 className="size-4" aria-hidden /> Xóa mềm
        </button>}
      </DropdownMenu>
      <Modal open={deleting} onClose={() => setDeleting(false)} closeDisabled={pending} title="Xóa mã giảm giá khỏi danh sách đang dùng?"
        footer={<>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => setDeleting(false)}>Hủy</Button>
          {issue ? (
            <Button type="button" variant="secondary" onClick={() => { setDeleting(false); void onReconcile().then((success) => { if (success) setIssue(undefined); }); }}>Tải lại danh sách</Button>
          ) : (
            <Button type="button" variant="danger" disabled={!canWrite} isLoading={pending} onClick={() => void handleDelete()}>Xóa mềm</Button>
          )}
        </>}
      >
        <div data-frame="IND-EX-OVL-053" className="space-y-2">
          <p className="font-semibold break-words [overflow-wrap:anywhere]">{voucher.code}</p>
          <p className="text-sm text-muted">
            Bản ghi sẽ chuyển sang trạng thái đã xóa. Khoản giảm trên các đơn đã tạo không thay đổi.
          </p>
          {issue && <p role="alert" className="text-sm text-danger-700">{voucherWriteMessages[issue]}</p>}
        </div>
      </Modal>
    </>
  );
}
