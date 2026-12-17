import type { ReactNode } from 'react';

interface FormFooterProps {
  children: ReactNode;
  status?: ReactNode;
}

export function FormFooter({ children, status }: FormFooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line py-4">
      {status && <p className="mr-auto text-sm font-medium text-muted">{status}</p>}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-3">{children}</div>
    </div>
  );
}
