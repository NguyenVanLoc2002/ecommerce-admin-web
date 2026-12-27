import { useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu } from 'lucide-react';
import { useLogout } from '@/shared/hooks/useLogout';
import { useAuthStore } from '@/shared/stores/authStore';
import { useUiStore } from '@/shared/stores/uiStore';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { Breadcrumb } from './Breadcrumb';

const roleLabels: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  SUPER_ADMIN: 'Quản trị cấp cao',
  STAFF: 'Nhân viên',
};

export function Header() {
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const logout = useLogout();
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLButtonElement>(null);

  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
    || user?.email || 'Tài khoản';
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  return (
    <header lang="vi" className="sticky top-0 z-header flex h-[var(--header-height)] shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-[var(--space-header)]">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          className="size-11 shrink-0 shell:hidden"
          aria-label="Điều hướng"
          aria-expanded={sidebarOpen}
        >
          <Menu className="h-5 w-5" aria-hidden />
        </Button>
        <Breadcrumb />
      </div>
      <Button
        ref={accountRef}
        type="button"
        variant="ghost"
        onClick={() => setAccountOpen((value) => !value)}
        className="h-auto min-h-11 min-w-0 shrink-0 px-1.5 py-1"
        aria-label={`Tài khoản ${name}`}
        aria-expanded={accountOpen}
        aria-haspopup="menu"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
          {initials}
        </span>
        <span className="hidden min-w-0 text-left sm:block">
          <span className="block max-w-40 truncate text-xs font-semibold text-ink">{name}</span>
          {role && <span className="block text-xs text-muted">{roleLabels[role] ?? role}</span>}
        </span>
        <ChevronDown className="size-3.5 shrink-0" aria-hidden />
      </Button>
      <DropdownMenu open={accountOpen} anchorRef={accountRef} onClose={() => setAccountOpen(false)}>
        <Button
          type="button"
          variant="ghost"
          className="w-full justify-start"
          onClick={() => logout.mutate()}
          isLoading={logout.isPending}
          leftIcon={<LogOut className="size-4" aria-hidden />}
        >
          Đăng xuất
        </Button>
      </DropdownMenu>
    </header>
  );
}
