import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { cn } from '@/shared/utils/cn';
import { useUiStore } from '@/shared/stores/uiStore';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);

  return (
    <div className={cn('min-h-screen bg-canvas', collapsed
      ? '[--shell-sidebar:var(--rail-width)]'
      : '[--shell-sidebar:var(--sidebar-width)]')}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-toast focus:m-3 focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:text-sm"
      >
        Đến nội dung chính
      </a>
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      <div className="flex min-h-screen min-w-0 flex-col shell:ml-[var(--shell-sidebar)]">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full min-w-0 max-w-[var(--content-width)] flex-1 px-[var(--space-content)] py-5 focus:outline-none shell:py-7"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
