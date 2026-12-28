import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useDeleteVariant } from '../hooks/useDeleteVariant';
import type { ProductVariant } from '../types/product.types';

interface VariantRowActionsProps {
  productId: string;
  variant: ProductVariant;
  onEdit: (variant: ProductVariant) => void;
}

export function VariantRowActions({ productId, variant, onEdit }: VariantRowActionsProps) {
  const { confirm } = useConfirmDialog();
  const deleteVariant = useDeleteVariant(productId);
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const handleDelete = async () => {
    setMenuOpen(false);
    const ok = await confirm({
      title: 'Xóa biến thể?',
      description: `"${variant.variantName}" (${variant.sku}) sẽ được đánh dấu đã xóa và ẩn khỏi danh sách đang dùng.`,
      confirmLabel: 'Xóa',
      variant: 'destructive',
    });
    if (!ok) return;

    try {
      await deleteVariant.mutateAsync(variant.id);
      toast.success('Đã xóa biến thể.');
    } catch (err) {
      if (err instanceof AppError) {
        if (err.code === 'CONFLICT') {
          toast.error('Không thể xóa biến thể đang có hàng giữ chỗ.');
        } else {
          toast.error(getAdminErrorMessage(err, 'Không xóa được biến thể.'));
        }
      } else {
        toast.error('Không xóa được biến thể. Vui lòng thử lại.');
      }
    }
  };

  return (
    <div className="relative flex justify-end">
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-sm"
        onClick={() => setMenuOpen((v) => !v)}
        aria-label="Thao tác"
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>

      <DropdownMenu open={menuOpen} anchorRef={buttonRef} onClose={() => setMenuOpen(false)} width={144}>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => {
            setMenuOpen(false);
            onEdit(variant);
          }}
        >
          <Pencil className="h-4 w-4 text-gray-400" />
          Chỉnh sửa
        </button>
        <div className="my-1 border-t border-gray-100" />
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger-600 hover:bg-danger-50"
          onClick={() => void handleDelete()}
        >
          <Trash2 className="h-4 w-4" />
          Xóa
        </button>
      </DropdownMenu>
    </div>
  );
}
