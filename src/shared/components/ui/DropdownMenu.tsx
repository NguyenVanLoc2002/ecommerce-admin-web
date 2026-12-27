import {
  Children, cloneElement, isValidElement, useLayoutEffect, useRef, useState,
  type HTMLAttributes, type KeyboardEvent, type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { focusableElements } from './useDialogFocus';

interface DropdownMenuProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement>;
  onClose: () => void;
  width?: number;
  children: React.ReactNode;
}

const GUTTER = 8;

export function DropdownMenu({ open, anchorRef, onClose, width = 176, children }: DropdownMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const [position, setPosition] = useState<{ top: number; left: number; width: number; maxHeight: number }>();

  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const menu = menuRef.current;
    if (!open || !anchor || !menu) return;

    const updatePosition = () => {
      const rect = anchor.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const menuWidth = Math.min(width, viewportWidth - GUTTER * 2);
      const menuHeight = menu.scrollHeight + 2;
      const below = viewportHeight - rect.bottom - GUTTER * 2;
      const above = rect.top - GUTTER * 2;
      const openAbove = menuHeight > below && above > below;
      const maxHeight = Math.max(0, openAbove ? above : below);
      const top = openAbove
        ? rect.top - GUTTER - Math.min(menuHeight, maxHeight)
        : rect.bottom + GUTTER;
      const left = Math.max(GUTTER, Math.min(rect.right - menuWidth, viewportWidth - menuWidth - GUTTER));
      setPosition((current) =>
        current?.top === top && current.left === left && current.width === menuWidth
          && current.maxHeight === maxHeight
          ? current
          : { top, left, width: menuWidth, maxHeight },
      );
    };

    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.contains(event.target) && !anchor.contains(event.target)) {
        closeRef.current();
      }
    };
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) closeRef.current();
    });
    observer?.observe(anchor);

    updatePosition();
    (focusableElements(menu)[0] ?? menu).focus({ preventScroll: true });
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', outside);
      if (anchor.isConnected && menu.contains(document.activeElement)) {
        anchor.focus({ preventScroll: true });
      }
    };
  }, [anchorRef, open, width]);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    const menu = event.currentTarget;
    const items = focusableElements(menu);
    const index = items.findIndex((item) => item === document.activeElement);
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      anchorRef.current?.focus({ preventScroll: true });
      closeRef.current();
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        items[(index + 1) % items.length]?.focus();
        break;
      case 'ArrowUp':
        event.preventDefault();
        items[index <= 0 ? items.length - 1 : index - 1]?.focus();
        break;
      case 'Home':
        event.preventDefault();
        items[0]?.focus();
        break;
      case 'End':
        event.preventDefault();
        items.at(-1)?.focus();
        break;
    }
  }

  if (!open) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={anchorRef.current?.getAttribute('aria-label') ?? 'Thao tác'}
      tabIndex={-1}
      className="fixed z-menu overflow-y-auto overscroll-contain rounded-md border border-line bg-surface p-1 shadow-[var(--shadow-overlay)] focus:outline-none"
      style={position ?? { top: 0, left: 0, width, opacity: 0 }}
      onKeyDown={handleKey}
      onClickCapture={(event) => {
        // Give a dialog opened by an item a connected element to restore focus to.
        if (event.target instanceof Element && event.target.closest('[role="menuitem"]')) {
          anchorRef.current?.focus({ preventScroll: true });
        }
      }}
      onClick={(event) => event.stopPropagation()}
    >
      {Children.map(children, (child) =>
        isValidElement<HTMLAttributes<HTMLElement>>(child)
          ? cloneElement(child, { role: child.type === 'div' ? 'separator' : 'menuitem' })
          : child,
      )}
    </div>,
    document.body,
  );
}
