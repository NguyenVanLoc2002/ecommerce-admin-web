import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { Button } from './Button';
import { useDialogFocus } from './useDialogFocus';

type DrawerSide = 'right' | 'left';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  side?: DrawerSide;
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  inline?: boolean;
  closeOnBackdropClick?: boolean;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
}

const sideClasses: Record<DrawerSide, string> = {
  right: 'right-0 top-0 bottom-px animate-slide-in-right motion-reduce:animate-none',
  left: 'left-0 top-0 bottom-px animate-slide-in-left motion-reduce:animate-none',
};

const drawerWidths: Record<NonNullable<DrawerProps['size']>, string> = {
  sm: 'w-80',
  md: 'w-96',
  lg: 'w-[560px]',
};

export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'right',
  size = 'md',
  children,
  footer,
  className,
  inline = false,
  closeOnBackdropClick = true,
  onKeyDown,
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;

  useDialogFocus(panelRef, open && !inline, onClose);

  if (!open) return null;

  if (inline) {
    return (
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={false}
        aria-label={title ? undefined : 'Bảng bên'}
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={cn(
          'flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm focus-visible:outline-none',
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
              onClick={onClose}
              aria-label="Đóng"
              className="ml-4 shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>
        {footer && (
          <div className="overlay-actions">{footer}</div>
        )}
      </div>
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-overlay">
      <div
        className="absolute inset-0 bg-black/50 animate-fade-in motion-reduce:animate-none"
        aria-hidden
        onClick={closeOnBackdropClick ? onClose : undefined}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal
        aria-label={title ? undefined : 'Bảng bên'}
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={cn(
          'absolute z-10 flex min-h-0 max-w-full max-h-[100dvh] flex-col overflow-hidden bg-white shadow-[var(--shadow-overlay)] focus-visible:outline-none',
          sideClasses[side],
          drawerWidths[size],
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
              onClick={onClose}
              aria-label="Đóng"
              className="ml-4 shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          {children}
        </div>
        {footer && (
          <div className="overlay-actions">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}
