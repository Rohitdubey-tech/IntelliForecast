import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import Button from './Button';
import { useClickOutside } from '../../lib/useApi';

export function Dialog({ open, onClose, title, description, children, footer, width = 'max-w-md' }) {
  const panel = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    lastFocus.current = document.activeElement;
    const t = setTimeout(() => {
      const el = panel.current?.querySelector('[data-autofocus], button:not([disabled]), input, select');
      el?.focus();
    }, 10);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll('button:not([disabled]), input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      lastFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-[#0F172A]/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className={`relative w-full ${width} animate-slide-up rounded-t-xl border border-line bg-surface shadow-dialog sm:rounded-xl`}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4">
          <div>
            <h2 id="dialog-title" className="text-base font-semibold text-ink">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-ink-secondary">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 rounded-md p-1 text-ink-secondary hover:bg-subtle hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children && <div className="px-5 pt-4">{children}</div>}
        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-line bg-canvas px-5 py-3 sm:flex-row sm:justify-end sm:rounded-b-xl">{footer}</div>
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', tone = 'primary', loading = false, children }) {
  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

/** Lightweight dropdown: trigger renders a button; the panel closes on outside click / Escape. */
export function Menu({ trigger, children, align = 'right', width = 'w-56', label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close, open);
  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute z-40 mt-1.5 ${width} max-w-[calc(100vw-1.5rem)] origin-top animate-pop-in rounded-lg border border-line bg-surface p-1 shadow-pop ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {typeof children === 'function' ? children({ close }) : children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon: Icon, children, onClick, tone, active, trailing }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`group/item flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors duration-100 hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none ${
        tone === 'danger' ? 'text-danger-ink' : 'text-ink'
      } ${active ? 'bg-subtle font-medium' : ''}`}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0 text-ink-secondary transition-colors group-hover/item:text-ink" aria-hidden="true" />}
      <span className="flex-1">{children}</span>
      {trailing}
    </button>
  );
}

export const MenuSeparator = () => <div className="my-1 h-px bg-line" role="separator" />;
