import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, MoreHorizontal, Pencil, Layers, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { routes } from '@/constants/routes';
import { useDeleteProduct } from '../hooks/useDeleteProduct';
import { ProductQuickEdit } from './ProductQuickEdit';
import { useProductWriteAccess } from '../hooks/useProductWriteAccess';
import type { ProductListItem } from '../types/product.types';

interface ProductRowActionsProps {
  product: ProductListItem;
}

export function ProductRowActions({ product }: ProductRowActionsProps) {
  const navigate = useNavigate();
  const { confirm } = useConfirmDialog();
  const deleteProduct = useDeleteProduct();
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const canWrite = useProductWriteAccess();
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleDelete = async () => {
    setMenuOpen(false);
    const ok = await confirm({
      title: 'Xóa sản phẩm?',
      description: `“${product.name}” sẽ được đánh dấu đã xóa và ẩn khỏi danh sách đang sử dụng.`,
      confirmLabel: 'Xóa',
      variant: 'destructive',
    });
    if (!ok) return;

    try {
      await deleteProduct.mutateAsync(product.id);
      toast.success('Đã xóa sản phẩm.');
    } catch (err) {
      if (err instanceof AppError) {
        toast.error(getAdminErrorMessage(err, 'Không xóa được sản phẩm.'));
      } else {
        toast.error('Không xóa được sản phẩm. Vui lòng thử lại.');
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
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>

      {quickOpen && <ProductQuickEdit product={product} onClose={() => { setQuickOpen(false); buttonRef.current?.focus({ preventScroll: true }); }} />}
      <DropdownMenu open={menuOpen} anchorRef={buttonRef} onClose={() => setMenuOpen(false)}>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => {
            setMenuOpen(false);
            navigate(routes.products.detail(product.id));
          }}
        >
          <Eye className="h-4 w-4 text-gray-400" />
          Chi tiết
        </button>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => {
            setMenuOpen(false);
            navigate(routes.products.edit(product.id));
          }}
        >
          <Pencil className="h-4 w-4 text-gray-400" />
          Chỉnh sửa
        </button>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => {
            setMenuOpen(false);
            navigate(routes.products.variants(product.id));
          }}
        >
          <Layers className="h-4 w-4 text-gray-400" />
          Quản lý biến thể
        </button>
        {canWrite && product.writeVersion && product.isDeleted === false && <button
          type="button" className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => { buttonRef.current?.focus({ preventScroll: true }); setMenuOpen(false); setQuickOpen(true); }}>
          <Pencil className="h-4 w-4 text-gray-400" /> Chỉnh sửa nhanh
        </button>}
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
