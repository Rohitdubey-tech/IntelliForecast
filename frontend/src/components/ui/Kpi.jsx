import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Skeleton } from './Feedback';

/**
 * Change indicator. `goodWhen` decides colour: 'up' (default), 'down' (e.g. risk), or 'neutral'.
 */
export function Delta({ value, format = (v) => `${Math.abs(v).toFixed(1)}%`, goodWhen = 'up', className = '' }) {
  if (value == null || Number.isNaN(value)) return <span className={`text-xs text-ink-secondary ${className}`}>No prior data</span>;
  const flat = Math.abs(value) < 0.05;
  const up = value > 0;
  const good = goodWhen === 'neutral' || flat ? null : goodWhen === 'up' ? up : !up;
  const tone = good == null ? 'text-ink-secondary bg-subtle' : good ? 'text-success-ink bg-success-soft' : 'text-danger-ink bg-danger-soft';
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex h-5 items-center gap-0.5 rounded px-1 text-xs font-medium num ${tone} ${className}`}>
      <Icon className="h-3 w-3" aria-hidden="true" strokeWidth={2.5} />
      <span className="sr-only">{flat ? 'unchanged' : up ? 'up' : 'down'}</span>
      {format(value)}
    </span>
  );
}

export function KpiCard({ label, value, unit, delta, comparison, footer, loading, title }) {
  return (
    <div className="hover-card flex min-w-0 flex-col rounded-lg border border-line bg-surface px-4 py-3.5" title={title}>
      <p className="truncate text-xs font-medium text-ink-secondary">{label}</p>
      {loading ? (
        <>
          <Skeleton className="mt-2.5 h-7 w-28" />
          <Skeleton className="mt-3 h-3.5 w-36" />
        </>
      ) : (
        <>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-3xl font-semibold tracking-[-0.01em] text-ink num">{value}</span>
            {unit && <span className="text-sm text-ink-secondary">{unit}</span>}
          </div>
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            {delta}
            {comparison && <span className="truncate text-xs text-ink-secondary">{comparison}</span>}
          </div>
          {footer && <div className="mt-3">{footer}</div>}
        </>
      )}
    </div>
  );
}

/** Compact stat used inside cards and summary strips. */
export function Stat({ label, value, sub, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="truncate text-xs text-ink-secondary">{label}</p>
      <p className="mt-0.5 truncate text-lg font-semibold text-ink num">{value}</p>
      {sub && <p className="truncate text-xs text-ink-secondary">{sub}</p>}
    </div>
  );
}

/** Thin horizontal meter (0–100). */
export function Meter({ value, marker, tone = 'accent', label }) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const color = { accent: 'bg-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone];
  return (
    <div className="relative h-1.5 w-full rounded-full bg-subtle" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      {marker != null && (
        <div className="absolute -top-0.5 h-2.5 w-0.5 rounded bg-ink-secondary" style={{ left: `calc(${Math.max(0, Math.min(100, marker))}% - 1px)` }} aria-hidden="true" />
      )}
    </div>
  );
}
