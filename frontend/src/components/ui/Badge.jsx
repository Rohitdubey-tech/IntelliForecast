import React from 'react';

const TONES = {
  neutral: 'bg-subtle text-ink-secondary border-line',
  accent: 'bg-accent-soft text-accent border-accent-line',
  success: 'bg-success-soft text-success-ink border-success-line',
  warning: 'bg-warning-soft text-warning-ink border-warning-line',
  danger: 'bg-danger-soft text-danger-ink border-danger-line',
};

const DOTS = {
  neutral: 'bg-ink-muted',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export function Badge({ tone = 'neutral', dot = false, className = '', children }) {
  return (
    <span className={`inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded border px-1.5 text-2xs font-medium ${TONES[tone]} ${className}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Text + dot status indicator, used in dense tables where a filled badge is too loud. */
export function StatusDot({ tone = 'neutral', children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink ${className}`}>
      <span className={`h-2 w-2 rounded-full ${DOTS[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}

// Map backend inventory semantics to UI tones/labels in one place.
export const INVENTORY_ACTION = {
  'REORDER NOW': { tone: 'danger', label: 'Reorder now' },
  'SCHEDULE REORDER': { tone: 'warning', label: 'Schedule reorder' },
  'REDUCE / PROMOTE': { tone: 'accent', label: 'Overstocked' },
  OPTIMAL: { tone: 'success', label: 'Healthy' },
};

export const RISK_TONE = { HIGH: 'danger', MEDIUM: 'warning', LOW: 'success' };
