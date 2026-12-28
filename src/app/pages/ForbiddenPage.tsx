import { usePageTitle } from '@/shared/hooks/usePageTitle';
import { ForbiddenState } from '@/shared/components/feedback/ForbiddenState';

export function ForbiddenPage() {
  usePageTitle('Không có quyền truy cập');
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <ForbiddenState />
    </div>
  );
}
