import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { useBreadcrumbLabels } from './useBreadcrumbLabel';
import { buildCrumbs } from './breadcrumbUtils';

interface BreadcrumbProps {
  className?: string;
}

export function Breadcrumb({ className }: BreadcrumbProps) {
  const { pathname } = useLocation();
  const labels = useBreadcrumbLabels();
  const crumbs = buildCrumbs(pathname, labels);

  if (crumbs.length <= 1) return <span className="truncate text-sm font-semibold text-ink">Trang quản trị</span>;

  return (
    <nav aria-label="Đường dẫn" className={cn('flex min-w-0 items-center', className)}>
      <ol className="flex min-w-0 items-center gap-1">
        {crumbs.map((crumb, index) => (
          <li key={`${crumb.path ?? crumb.label}-${index}`} className={cn('min-w-0 items-center gap-1', crumb.isCurrent ? 'flex' : 'hidden md:flex')}>
            {index > 0 && (
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted md:block" aria-hidden />
            )}
            {crumb.isCurrent || !crumb.path ? (
              <span
                className="text-sm font-medium text-gray-700 truncate max-w-[180px]"
                aria-current={crumb.isCurrent ? 'page' : undefined}
              >
                {index === 0 ? 'Trang quản trị' : crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.path}
                className="text-sm text-gray-500 hover:text-gray-700 truncate max-w-[180px]"
              >
                {index === 0 ? 'Trang quản trị' : crumb.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
