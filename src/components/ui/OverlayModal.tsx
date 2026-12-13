import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface OverlayModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const OverlayModal: React.FC<OverlayModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => {
        const firstInput = cardRef.current?.querySelector<HTMLElement>(
          'input:not([type="hidden"]), select, button[type="submit"]'
        );
        firstInput?.focus();
      }, 60);

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    // Return focus when closing so no descendant keeps focus while inert
    if (cardRef.current?.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
      previousFocusRef.current?.focus();
    }
  }, [open, onClose]);

  return (
    <div
      className={`overlay-scrim ${open ? 'open' : ''}`}
      role={open ? 'dialog' : undefined}
      aria-modal={open ? 'true' : undefined}
      aria-label={open ? title : undefined}
      inert={!open ? true : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" ref={cardRef}>
        <div className="sheet-grab" aria-hidden="true" />
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.015em' }}>{title}</h2>
            {subtitle && (
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 2 }}>{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
