import { useEffect, useRef, useState } from 'react';
import { Eye, MoreHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useAuthStore } from '@/shared/stores/authStore';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useDeleteUser } from '../hooks/useDeleteUser';
import type { AdminUser } from '../types/user.types';

interface UserRowActionsProps {
  user: AdminUser;
  onView: (user: AdminUser) => void;
}

export function UserRowActions({ user, onView }: UserRowActionsProps) {
  const { confirm } = useConfirmDialog();
  const currentUser = useAuthStore((state) => state.user);
  const deleteUser = useDeleteUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const isCurrentUser = String(currentUser?.id ?? '') === user.id;

  const handleDelete = async () => {
    setMenuOpen(false);

    const ok = await confirm({
      title: 'Soft-delete staff account?',
      description:
        'The account will be removed from the staff list and can no longer sign in. Its record will be retained.',
      confirmLabel: 'Soft-delete account',
      variant: 'destructive',
    });

    if (!ok) {
      return;
    }

    try {
      await deleteUser.mutateAsync(user.id);
      toast.success('Staff account deleted.');
    } catch (error) {
      if (error instanceof AppError) {
        switch (error.code) {
          case 'USER_NOT_FOUND':
            toast.error('Staff account not found.');
            break;
          case 'FORBIDDEN':
            toast.error(error.message || 'You cannot delete this staff account.');
            break;
          default:
            toast.error(error.message || 'Failed to delete staff account.');
        }
      } else {
        toast.error('Failed to delete staff account.');
      }
    }
  };

  return (
    <div className="relative flex justify-end" onClick={(event) => event.stopPropagation()}>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-sm"
        onClick={() => setMenuOpen((value) => !value)}
        aria-label="Row actions"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>

      <DropdownMenu open={menuOpen} anchorRef={buttonRef} onClose={() => setMenuOpen(false)}>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => {
            setMenuOpen(false);
            onView(user);
          }}
        >
          <Eye className="h-4 w-4 text-gray-400" />
          View details
        </button>
        <div className="my-1 border-t border-gray-100" />
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger-600 hover:bg-danger-50 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => void handleDelete()}
          disabled={isCurrentUser || deleteUser.isPending}
          title={
            isCurrentUser ? 'You cannot delete your own account.' : 'Soft-delete staff account'
          }
        >
          <Trash2 className="h-4 w-4" />
          Soft-delete account
        </button>
      </DropdownMenu>
    </div>
  );
}
