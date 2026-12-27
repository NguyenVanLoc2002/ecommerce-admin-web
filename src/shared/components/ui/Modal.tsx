import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { Button } from './Button';
import { useDialogFocus } from './useDialogFocus';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  closeOnBackdropClick?: boolean;
  closeDisabled?: boolean;
  inline?: boolean;
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
  full: 'max-w-5xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  children,
  footer,
  className,
  closeOnBackdropClick = true,
  closeDisabled = false,
  inline = false,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;

  const requestClose = () => { if (!closeDisabled) onClose(); };
  useDialogFocus(panelRef, open && !inline, requestClose);

  if (!open) return null;

  if (inline) {
    return (
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={false}
        aria-label={title ? undefined : 'Hộp thoại'}
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'w-full rounded-lg border border-gray-200 bg-white shadow-sm focus-visible:outline-none',
          className,
        )}
      >
        {title && (
          <div className="flex items-start justify-between shrink-0 border-b px-4 py-4 sm:px-6">
            <div>
              <h2 id={titleId} className="text-base font-semibold text-gray-900">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-sm text-gray-500">
                  {description}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label="Đóng"
              className="ml-4 shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        <div className="px-4 py-4 sm:px-6">{children}</div>
        {footer && <div className="overlay-actions">{footer}</div>}
      </div>
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-overlay flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 animate-fade-in motion-reduce:animate-none"
        aria-hidden
        onClick={closeOnBackdropClick ? requestClose : undefined}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal
        aria-label={title ? undefined : 'Hộp thoại'}
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[calc(100dvh-2rem)] w-full min-w-0 flex-col overflow-hidden rounded-lg bg-white shadow-[var(--shadow-overlay)] focus-visible:outline-none animate-scale-in motion-reduce:animate-none',
          sizeClasses[size],
          className,
        )}
      >
        {title && (
          <div className="flex items-start justify-between shrink-0 border-b px-4 py-4 sm:px-6">
            <div>
              <h2 id={titleId} className="text-base font-semibold text-gray-900">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-sm text-gray-500">
                  {description}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label="Đóng"
              className="ml-4 shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">{children}</div>
        {footer && <div className="overlay-actions">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
