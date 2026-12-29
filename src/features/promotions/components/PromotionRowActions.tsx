import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ellipsis, Eye, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { routes } from '@/constants/routes';
import type { PromotionSummary } from '../types/promotion.types';
import { useDeletePromotion } from '../hooks/useDeletePromotion';
import { promotionWriteFailure } from '../lib/promotionPresentation';

const item = 'flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-primary-50 focus-visible:outline-primary-500';

interface PromotionRowActionsProps {
  promotion: PromotionSummary;
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
  onReload: () => Promise<unknown>;
}

export function PromotionRowActions({ promotion, canWrite, recheckWrite, onReload }: PromotionRowActionsProps) {
  const { confirm } = useConfirmDialog();
  const mutation = useDeletePromotion();
  const trigger = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);

  async function remove() {
    if (!canWrite || lock.current || blocked) return;
    lock.current = true;
    setOpen(false);
    try {
      const ok = await confirm({
        title: 'Xóa khuyến mãi?',
        description: `“${promotion.name}” sẽ bị xóa mềm. Mã giảm giá gắn với khuyến mãi này có thể không dùng được cho đơn mới. Khoản giảm của đơn đã lưu không thay đổi.`,
        confirmLabel: 'Xóa khuyến mãi',
        cancelLabel: 'Hủy',
        variant: 'destructive',
      });
      if (!ok) return;
      if (!(await recheckWrite())) {
        toast.error('Không xác minh được quyền xóa khuyến mãi.');
        return;
      }
      await mutation.mutateAsync(promotion.id);
      toast.success('Đã xóa khuyến mãi.');
    } catch (error) {
      const outcome = promotionWriteFailure(error);
      setBlocked(outcome.blocked);
      toast.error(outcome.message);
      // Fetch server state, never resend DELETE.
      await onReload();
    } finally {
      lock.current = false;
    }
  }

  return (
    <div className="flex items-center">
      <Button type="button" ref={trigger} variant="ghost" size="icon-sm"
        aria-label={`Thao tác: ${promotion.name}`} aria-expanded={open} aria-haspopup="menu"
        disabled={mutation.isPending} onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); }
        }}>
        <Ellipsis className="h-4 w-4" />
      </Button>
      <DropdownMenu open={open} anchorRef={trigger} onClose={() => setOpen(false)} width={202}>
        <Link className={item} to={routes.promotions.edit(promotion.id)} onClick={() => setOpen(false)}>
          {canWrite ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {canWrite ? 'Chỉnh sửa' : 'Xem chi tiết'}
        </Link>
        {canWrite && !blocked && (
          <button type="button" className={`${item} text-danger-700`} onClick={() => void remove()}>
            <Trash2 className="h-4 w-4" /> Xóa khuyến mãi
          </button>
        )}
        {blocked && <button type="button" className={item} onClick={() => void onReload()}>Đối chiếu danh sách</button>}
      </DropdownMenu>
    </div>
  );
}
