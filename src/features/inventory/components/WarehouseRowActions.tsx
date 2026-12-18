import { useRef, useState } from 'react';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { usePermission } from '@/constants/permissions';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useDeleteWarehouse } from '../hooks/useDeleteWarehouse';
import type { Warehouse } from '../types/inventory.types';

interface WarehouseRowActionsProps {
  warehouse: Warehouse;
  onEdit: (warehouse: Warehouse) => void;
}

export function WarehouseRowActions({ warehouse, onEdit }: WarehouseRowActionsProps) {
  const canWrite = usePermission('warehouses', 'write');
  const { confirm } = useConfirmDialog();
  const deleteWarehouse = useDeleteWarehouse();
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  if (!canWrite) {
    return null;
  }

  const handleDelete = async () => {
    setMenuOpen(false);
    const ok = await confirm({
      title: 'Xóa kho?',
      description: `"${warehouse.name}" sẽ được đánh dấu đã xóa và ẩn khỏi danh sách đang hoạt động.`,
      confirmLabel: 'Xóa kho',
      variant: 'destructive',
    });
    if (!ok) return;

    try {
      await deleteWarehouse.mutateAsync(warehouse.id);
      toast.success('Đã xóa kho.');
    } catch (err) {
      if (err instanceof AppError) {
        toast.error(err.message);
      } else {
        toast.error('Không thể xóa kho. Vui lòng thử lại.');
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
        aria-label={`Thao tác kho ${warehouse.name}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>

      <DropdownMenu open={menuOpen} anchorRef={buttonRef} onClose={() => setMenuOpen(false)} width={160}>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => {
            setMenuOpen(false);
            onEdit(warehouse);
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
          Xóa kho
        </button>
      </DropdownMenu>
    </div>
  );
}
