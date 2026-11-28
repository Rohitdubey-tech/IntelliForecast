import React from 'react';

export function Card({ className = '', children, as: As = 'section', ...rest }) {
  return (
    <As className={`rounded-lg border border-line bg-surface ${className}`} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, description, actions, className = '', border = false }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-3.5 sm:flex-nowrap ${border ? 'border-b border-line pb-3' : 'pb-1'} ${className}`}>
      <div className="min-w-0 sm:flex-1">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`px-4 pb-4 pt-3 ${className}`}>{children}</div>;
}
