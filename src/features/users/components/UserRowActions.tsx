import { useEffect, useRef, useState } from 'react';
import { Eye, Lock, MoreHorizontal, Trash2, Unlock } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useUserAccountActions, type UserAccountAction } from '../hooks/useUserAccountActions';
import { UserAccountActionDialog } from './UserAccountActionDialog';
import type { AdminUser } from '../types/user.types';

interface UserRowActionsProps {
  user: AdminUser;
  onView: (user: AdminUser) => void;
}

export function UserRowActions({ user, onView }: UserRowActionsProps) {
  const { canManage, statusAction } = useUserAccountActions(user);
  const [menuOpen, setMenuOpen] = useState(false);
  const [action, setAction] = useState<UserAccountAction>();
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

  const openAction = (next: UserAccountAction) => {
    if (!canManage) return;
    setMenuOpen(false);
    buttonRef.current?.focus();
    setAction(next);
  };

  return (
    <div className="relative flex justify-end" onClick={(event) => event.stopPropagation()}>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-sm"
        onClick={() => setMenuOpen((value) => !value)}
        aria-label="Thao tác nhân viên"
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
          Xem chi tiết
        </button>
        <div className="my-1 border-t border-gray-100" />
        {statusAction && (
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            onClick={() => openAction(statusAction)}
          >
            {statusAction === 'lock' ? (
              <Lock className="h-4 w-4" />
            ) : (
              <Unlock className="h-4 w-4" />
            )}
            {statusAction === 'lock' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
          </button>
        )}
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger-600 hover:bg-danger-50 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => openAction('delete')}
          disabled={!canManage}
          title={canManage ? 'Xóa mềm tài khoản nhân viên' : 'Bạn không có quyền quản lý tài khoản này.'}
        >
          <Trash2 className="h-4 w-4" />
          Xóa mềm tài khoản
        </button>
      </DropdownMenu>
      {action && canManage && (
        <UserAccountActionDialog user={user} action={action} onClose={() => setAction(undefined)} />
      )}
    </div>
  );
}
