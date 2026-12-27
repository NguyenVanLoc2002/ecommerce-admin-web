import { useEffect, useRef, type RefObject } from 'react';

const dialogStack: HTMLElement[] = [];
let previousOverflow = '';

export function focusableElements(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, [tabindex]',
  )).filter((element) =>
    element.tabIndex >= 0 && !element.matches(':disabled')
    && !element.closest('[inert], [hidden], [aria-hidden="true"]')
    && element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible',
  );
}

export function useDialogFocus(
  panelRef: RefObject<HTMLElement>,
  active: boolean,
  onClose: () => void,
) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!active || !panel) return;

    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialogStack.length === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    const parent = dialogStack.at(-1);
    if (parent) parent.inert = true;
    dialogStack.push(panel);
    panel.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || dialogStack.at(-1) !== panel) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== 'Tab') return;

      const items = focusableElements(panel);
      const focused = document.activeElement;
      const index = items.findIndex((item) => item === focused);
      const wrap = index === -1 || index === (event.shiftKey ? 0 : items.length - 1);
      if (wrap) {
        event.preventDefault();
        (items.at(event.shiftKey ? -1 : 0) ?? panel).focus();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      const wasTop = dialogStack.at(-1) === panel;
      dialogStack.splice(dialogStack.indexOf(panel), 1);
      const next = dialogStack.at(-1);
      if (!next) document.body.style.overflow = previousOverflow;

      if (wasTop) {
        if (next) next.inert = false;
        if (trigger?.isConnected && (!next || next.contains(trigger))) {
          trigger.focus({ preventScroll: true });
        } else {
          next?.focus();
        }
      }
    };
  }, [active, panelRef]);
}
