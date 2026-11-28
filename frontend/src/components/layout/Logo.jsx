import React from 'react';

export function LogoMark({ className = 'h-7 w-7' }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#111827" />
      <path d="M8 21.5 13 16l4 3.5 7-8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="11.5" r="2.2" fill="#3B82F6" />
    </svg>
  );
}

export function Wordmark({ sub = true }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <LogoMark />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-semibold tracking-[-0.01em] text-ink">IntelliForecast</p>
        {sub && <p className="truncate text-2xs text-ink-secondary">Demand & inventory planning</p>}
      </div>
    </div>
  );
}
