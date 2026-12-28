import { usePageTitle } from '@/shared/hooks/usePageTitle';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';

export function NotFoundPage() {
  usePageTitle('Không tìm thấy trang');
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <NotFoundState />
    </div>
  );
}
