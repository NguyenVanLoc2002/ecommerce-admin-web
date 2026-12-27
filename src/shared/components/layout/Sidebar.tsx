import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { useAuthStore } from '@/shared/stores/authStore';
import { useUiStore } from '@/shared/stores/uiStore';
import { Role } from '@/shared/types/auth.types';
import { useReservationAccess } from '@/features/inventory/hooks/useReservationAccess';
import { useRefundCaseAccess } from '@/features/refund-cases/useRefundCaseAccess';
import { useExceptionAccess } from '@/features/shipping-exceptions/useExceptionAccess';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { useMarketingNavigation } from '@/features/marketing/useMarketingPermission';
import { Drawer } from '@/shared/components/ui/Drawer';
import { dashboardNavItem, sidebarNavGroups, type SidebarNavItem } from './navigation';

const DESKTOP = '(min-width: 901px)';

function isRouteActive(pathname: string, item: SidebarNavItem) {
  if (item.to === '/') return pathname === '/';
  const prefixes = item.matchPrefixes?.length ? item.matchPrefixes : [item.to];
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

const navControl = 'flex min-h-[38px] w-full min-w-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] font-semibold text-muted hover:bg-canvas hover:text-ink';

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={cn('flex h-[var(--header-height)] shrink-0 items-center gap-2.5 border-b border-line px-[18px]', collapsed && 'justify-center px-0')}>
      <span className="grid size-[34px] shrink-0 content-center justify-items-start gap-[3px] rounded-[9px] bg-primary-600 pl-2.5" aria-hidden>
        <i className="h-0.5 w-[15px] -skew-x-[22deg] rounded bg-white" />
        <i className="h-0.5 w-[11px] -skew-x-[22deg] rounded bg-white" />
        <i className="h-0.5 w-[7px] -skew-x-[22deg] rounded bg-white" />
      </span>
      <span className={cn('whitespace-nowrap text-[15px] font-bold tracking-[.07em]', collapsed && 'sr-only')}>
        LOCEN <span className="block text-[9px] tracking-[.19em] text-muted">STUDIO</span>
      </span>
    </div>
  );
}

export function Sidebar({
  collapsed,
  onToggleCollapsed,
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const { pathname } = useLocation();
  const role = useAuthStore((state) => state.role);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const isAdmin = role === Role.ADMIN || role === Role.SUPER_ADMIN;
  const reservationAccess = useReservationAccess();
  const canReadReservations = reservationAccess.isSuccess && reservationAccess.data !== null;
  const { canReadPromotions, canReadVouchers } = useMarketingNavigation();
  const policyPermissions = useStaffSessionPermissions({ refetchOnWindowFocus: true, refetchInterval: 15000 });
  const canReadShippingPolicy = policyPermissions.isSuccess && policyPermissions.data.active && Array.isArray(policyPermissions.data.permissions) &&
    policyPermissions.data.permissions.some(({ code, allowed }) => code === 'shipping.policy.read' && allowed);
  const canReadFinance = isAdmin && policyPermissions.isSuccess && policyPermissions.data.active &&
    policyPermissions.data.scope?.type === 'GLOBAL' && policyPermissions.data.scope.key === '' &&
    Array.isArray(policyPermissions.data.permissions) && policyPermissions.data.permissions.some(({ code, allowed }) => code === 'finance.read' && allowed);
  const exceptionAccess = useExceptionAccess();
  const canReadExceptions = exceptionAccess.canRead;
  const canReadRefundCases = useRefundCaseAccess().canRead;
  const visibleGroups = useMemo(
    () => sidebarNavGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => (!item.adminOnly || isAdmin)
            && (!item.requiresReservationAccess || canReadReservations)
            && (!item.shippingPolicyRead || canReadShippingPolicy)
            && (!item.exceptionRead || canReadExceptions)
            && (!item.refundCaseRead || canReadRefundCases)
            && (!item.financeRead || canReadFinance)
            && (!item.marketingRead || (item.marketingRead === 'promotion' ? canReadPromotions : canReadVouchers)),
        ),
      }))
      .filter((group) => group.items.length > 0),
    [isAdmin, canReadReservations, canReadPromotions, canReadVouchers, canReadShippingPolicy, canReadExceptions, canReadRefundCases, canReadFinance],
  );
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    sales: true,
    operations: true,
  });

  useEffect(() => {
    const activeGroup = visibleGroups.find((group) =>
      group.items.some((item) => isRouteActive(pathname, item)),
    );
    if (activeGroup) setExpandedGroups((current) => current[activeGroup.id]
      ? current
      : { ...current, [activeGroup.id]: true });
  }, [pathname, visibleGroups]);

  useEffect(() => setSidebarOpen(false), [pathname, setSidebarOpen]);

  useEffect(() => {
    const media = window.matchMedia?.(DESKTOP);
    if (!media) return;
    const closeOnDesktop = () => {
      if (media.matches) setSidebarOpen(false);
    };
    media.addEventListener('change', closeOnDesktop);
    return () => media.removeEventListener('change', closeOnDesktop);
  }, [setSidebarOpen]);

  function renderLink(item: SidebarNavItem, compact: boolean, nested = false, mobile = false) {
    const active = isRouteActive(pathname, item);
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        aria-current={active ? 'page' : undefined}
        title={compact ? item.label : undefined}
        onClick={mobile ? () => setSidebarOpen(false) : undefined}
        className={cn(
          navControl,
          nested && 'min-h-[34px] gap-2 px-2 text-xs font-normal',
          compact && 'justify-center px-0',
          active && 'bg-primary-50 text-primary-700 hover:bg-primary-50 hover:text-primary-700',
        )}
      >
        <item.icon className={cn('shrink-0', nested ? 'size-4' : 'size-[18px]')} aria-hidden />
        <span className={compact ? 'sr-only' : undefined}>{item.label}</span>
      </NavLink>
    );
  }

  function navigation(compact: boolean, mobile = false) {
    return (
      <nav lang="vi" className={cn('min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4', mobile && 'p-0')} aria-label="Điều hướng chính">
        {renderLink(dashboardNavItem, compact, false, mobile)}
        {visibleGroups.map((group) => {
          const expanded = !compact && Boolean(expandedGroups[group.id]);
          const active = group.items.some((item) => isRouteActive(pathname, item));
          const GroupIcon = group.items[0].icon;
          const Chevron = expanded ? ChevronDown : ChevronRight;
          return (
            <section key={group.id}>
              <button
                type="button"
                title={compact ? group.label : undefined}
                aria-expanded={expanded}
                className={cn(navControl, compact && 'justify-center px-0', active && 'text-primary-700')}
                onClick={() => {
                  if (compact) onToggleCollapsed();
                  setExpandedGroups((current) => ({ ...current, [group.id]: compact || !current[group.id] }));
                }}
              >
                <GroupIcon className="size-[18px] shrink-0" aria-hidden />
                <span className={compact ? 'sr-only' : 'flex-1'}>{group.label}</span>
                {!compact && <Chevron className="size-3.5 shrink-0" aria-hidden />}
              </button>
              {expanded && (
                <div className="mb-1.5 ml-[18px] mt-0.5 border-l border-line pl-2">
                  {group.items.map((item) => renderLink(item, false, true, mobile))}
                </div>
              )}
            </section>
          );
        })}
      </nav>
    );
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-sidebar hidden w-[var(--shell-sidebar)] flex-col border-r border-line bg-surface shell:flex">
        <Brand collapsed={collapsed} />
        {navigation(collapsed)}
        <div className="shrink-0 border-t border-line px-3 py-2.5">
          <button
            type="button"
            className={cn(navControl, collapsed && 'justify-center px-0')}
            aria-expanded={!collapsed}
            title={collapsed ? 'Mở rộng' : undefined}
            onClick={onToggleCollapsed}
          >
            <ToggleIcon className="size-[18px] shrink-0" aria-hidden />
            <span className={collapsed ? 'sr-only' : undefined}>{collapsed ? 'Mở rộng' : 'Thu gọn'}</span>
          </button>
        </div>
      </aside>
      <Drawer open={sidebarOpen} onClose={() => setSidebarOpen(false)} title="LOCEN STUDIO" side="left" size="sm">
        {navigation(false, true)}
      </Drawer>
    </>
  );
}
