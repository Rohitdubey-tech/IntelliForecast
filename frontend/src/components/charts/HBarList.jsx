import React from 'react';

/**
 * Ranked horizontal bars rendered in HTML: crisp at any width and every bar is labelled at its tip.
 * rows: [{ key, label, sub, value, display, color, extra }]
 */
export default function HBarList({ rows, max, color = '#2563EB', labelWidth = 'w-32 sm:w-40' }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value || 0));
  return (
    <ul className="focus-list -mx-2 space-y-0.5">
      {rows.map((r) => (
        <li key={r.key} className="focus-item group flex items-center gap-3 rounded-md px-2 py-1 text-xs hover:bg-canvas" title={`${r.label}: ${r.display}`}>
          <div className={`${labelWidth} min-w-0 shrink-0`}>
            <p className="truncate font-medium text-ink">{r.label}</p>
            {r.sub && <p className="truncate text-2xs text-ink-secondary">{r.sub}</p>}
          </div>
          <div className="relative h-2 flex-1 rounded-sm bg-canvas">
            <div
              className="h-full rounded-r-[3px] transition-[width,filter] duration-300 group-hover:brightness-110"
              style={{ width: `${Math.max(1.5, ((r.value || 0) / top) * 100)}%`, background: r.color || color }}
            />
          </div>
          <div className="w-24 shrink-0 text-right">
            <span className="font-medium text-ink num">{r.display}</span>
            {r.extra && <span className="ml-1.5 text-ink-secondary num">{r.extra}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Bars that grow left (negative) or right (positive) from a shared zero line.
 * rows: [{ key, label, value, display, title }]
 */
export function DivergingBarList({ rows, posColor = '#2563EB', negColor = '#EB6834', labelWidth = 'w-36 sm:w-44' }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.value || 0)));
  return (
    <ul className="focus-list -mx-2 space-y-0.5">
      {rows.map((r) => {
        const pct = (Math.abs(r.value || 0) / max) * 50;
        const pos = (r.value || 0) >= 0;
        return (
          <li key={r.key} className="focus-item group flex items-center gap-3 rounded-md px-2 py-1 text-xs hover:bg-canvas" title={r.title || `${r.label}: ${r.display}`}>
            <span className={`${labelWidth} shrink-0 truncate font-medium text-ink`}>{r.label}</span>
            <div className="relative h-3.5 flex-1">
              <div className="absolute inset-y-[-3px] left-1/2 w-px bg-line-strong" aria-hidden="true" />
              <div
                className="absolute top-1/2 h-2 -translate-y-1/2 transition-[filter] duration-150 group-hover:brightness-110"
                style={{
                  background: pos ? posColor : negColor,
                  width: `${Math.max(0.6, pct)}%`,
                  left: pos ? '50%' : `${50 - Math.max(0.6, pct)}%`,
                  borderRadius: pos ? '0 3px 3px 0' : '3px 0 0 3px',
                }}
              />
            </div>
            <span className="w-16 shrink-0 text-right font-medium text-ink num">{r.display}</span>
          </li>
        );
      })}
    </ul>
  );
}
