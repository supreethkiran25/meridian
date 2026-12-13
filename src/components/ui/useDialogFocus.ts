import { useEffect, useRef } from 'react';

export function useDialogFocus(open: boolean, onClose: () => void) {
  const card = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    const node = card.current;
    if (!open || !node) return;
    const previous = document.activeElement;
    const controls = () => Array.from(node.querySelectorAll<HTMLElement>(
      'input, select, textarea, button, a[href], [tabindex]'
    )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
    const frame = requestAnimationFrame(() => {
      const items = controls();
      (items.find(el => el.matches('input, select, textarea')) ?? items[0])?.focus();
    });
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab') return;
      const items = controls();
      const first = items[0], last = items.at(-1);
      if (!node.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', handle);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handle);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [open]);
  return card;
}
