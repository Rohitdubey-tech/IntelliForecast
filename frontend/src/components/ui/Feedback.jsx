import React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import Button from './Button';

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function ChartSkeleton({ height = 260 }) {
  return (
    <div className="flex flex-col justify-end gap-2" style={{ height }} aria-hidden="true">
      <div className="flex flex-1 items-end gap-2">
        {[40, 62, 48, 70, 55, 80, 66, 74, 58, 86, 72, 90].map((h, i) => (
          <div key={i} className="skeleton flex-1 rounded-sm" style={{ height: `${h}%` }} />
        ))}
      </div>
      <Skeleton className="h-3 w-full" />
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <div className="space-y-2.5 p-4" aria-hidden="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className={`h-4 ${c === 0 ? 'w-1/4' : 'flex-1'}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-10 text-center ${className}`}>
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink-secondary">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-ink-secondary">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className = '' }) {
  return (
    <EmptyState
      icon={AlertCircle}
      title="Couldn’t load this data"
      description={message}
      className={className}
      action={onRetry && <Button size="sm" onClick={() => onRetry()}>Try again</Button>}
    />
  );
}

const ALERT_TONES = {
  info: { cls: 'border-accent-line bg-accent-soft text-[#1E3A8A]', Icon: Info },
  success: { cls: 'border-success-line bg-success-soft text-[#14532D]', Icon: CheckCircle2 },
  warning: { cls: 'border-warning-line bg-warning-soft text-[#78350F]', Icon: TriangleAlert },
  danger: { cls: 'border-danger-line bg-danger-soft text-[#7F1D1D]', Icon: AlertCircle },
};

export function InlineAlert({ tone = 'info', title, children, action, className = '' }) {
  const { cls, Icon } = ALERT_TONES[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm ${cls} ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5 text-xs opacity-90' : ''}>{children}</div>}
      </div>
      {action}
    </div>
  );
}
