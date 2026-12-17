import { ShieldOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/ui/Button';

export function ForbiddenState() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 sm:py-16 text-center">
      <span className="mb-3 grid size-[50px] place-items-center rounded-lg bg-primary-50 text-primary-700" aria-hidden>
        <ShieldOff className="size-6" />
      </span>
      <h2 className="text-lg font-semibold text-ink">Access Denied</h2>
      <p className="mt-2 text-sm text-gray-500 max-w-sm">
        You don't have permission to view this page.
      </p>
      <Button variant="secondary" size="sm" className="mt-6" onClick={() => navigate(-1)}>
        Go back
      </Button>
    </div>
  );
}
