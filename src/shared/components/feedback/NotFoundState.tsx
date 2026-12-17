import { FileQuestion } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/shared/components/ui/Button';

interface NotFoundStateProps {
  title?: string;
  message?: string;
}

export function NotFoundState({
  title = 'Not Found',
  message = "The page or resource you're looking for doesn't exist.",
}: NotFoundStateProps) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 sm:py-16 text-center">
      <span className="mb-3 grid size-[50px] place-items-center rounded-lg bg-primary-50 text-primary-700" aria-hidden>
        <FileQuestion className="size-6" />
      </span>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-2 text-sm text-gray-500 max-w-sm">{message}</p>
      <Button variant="secondary" size="sm" className="mt-6" onClick={() => navigate(-1)}>
        Go back
      </Button>
    </div>
  );
}
