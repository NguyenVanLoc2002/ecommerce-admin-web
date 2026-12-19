import { NavLink } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { useAuthStore } from '@/shared/stores/authStore';
import { cn } from '@/shared/utils/cn';

export function LoyaltyTabs() {
  const role = useAuthStore((store) => store.role);
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') return null;
  const tabs = [
    { to: routes.loyalty.redemptions, label: 'Lượt đổi' },
    { to: routes.loyalty.programs, label: 'Chương trình' },
    { to: routes.loyalty.rewards, label: 'Quà đổi điểm' },
  ];
  return <nav aria-label="Danh mục Loyalty" className="flex flex-wrap gap-4 border-b border-line">
    {tabs.map(({ to, label }) => (
      <NavLink key={to} to={to} end className={({ isActive }) => cn(
        'border-b-2 px-2 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600',
        isActive ? 'border-primary-600 text-primary-700' : 'border-transparent text-muted hover:text-ink',
      )}>{label}</NavLink>
    ))}
  </nav>;
}
