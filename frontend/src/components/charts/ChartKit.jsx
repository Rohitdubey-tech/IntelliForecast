import React from 'react';
import { ResponsiveContainer } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { ChartSkeleton, EmptyState, ErrorState } from '../ui/Feedback';

// Validated categorical order (adjacent-pair CVD ΔE ≥ 9 on white). Assign in this order, never cycled.
export const CATEGORICAL = ['#2563EB', '#EB6834', '#1BAF7A', '#EDA100', '#E87BA4', '#008300', '#6250D6'];

export const COLORS = {
  actual: '#334155',
  forecast: '#2563EB',
  band: '#2563EB',
  primary: '#2563EB',
  secondary: '#94A3B8',
  comparison: '#EB6834',
  grid: '#EEF1F5',
  axis: '#E5E7EB',
  tick: '#64748B',
  reference: '#94A3B8',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
};

export const axisTick = { fill: COLORS.tick, fontSize: 11 };
export const xAxisProps = { tick: axisTick, tickLine: false, axisLine: { stroke: COLORS.axis }, tickMargin: 8 };
export const yAxisProps = { tick: axisTick, tickLine: false, axisLine: false, width: 48, tickMargin: 4 };
export const gridProps = { stroke: COLORS.grid, vertical: false };
export const cursorLine = { stroke: '#CBD5E1', strokeWidth: 1 };
export const cursorBar = { fill: '#F1F5F9' };
export const chartMargin = { top: 8, right: 8, bottom: 0, left: 0 };

/** Round axis ticks (0, 10K, 20K…) spanning [min, max]; min defaults to 0. */
export function niceTicks(max, count = 4, min = 0) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  if (hi - lo <= 0) return [0, 1];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw);
  const start = Math.floor(lo / step);
  const end = Math.ceil(hi / step);
  return Array.from({ length: end - start + 1 }, (_, i) => +((start + i) * step).toFixed(6));
}

/** Spread into a numeric <YAxis> to get round ticks for the given values. */
export function niceAxis(values, count = 4) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!nums.length) return {};
  const ticks = niceTicks(Math.max(...nums), count, Math.min(...nums));
  return { ticks, domain: [ticks[0], ticks[ticks.length - 1]], interval: 0 };
}

/** Category colour lookup that follows the entity (stable across filters). */
export function categoryColorMap(categories) {
  const sorted = [...new Set(categories)].sort();
  return Object.fromEntries(sorted.map((c, i) => [c, CATEGORICAL[i % CATEGORICAL.length]]));
}

export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter = (v) => v, footer, rows }) {
  if (!active || !payload?.length) return null;
  const items = (rows ? rows(payload) : payload).filter((p) => p.value != null && !(Array.isArray(p.value) && p.value[0] == null));
  if (!items.length) return null;
  return (
    <div className="min-w-[168px] rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      {label != null && <p className="mb-1.5 font-medium text-ink">{labelFormatter ? labelFormatter(label, payload) : label}</p>}
      <div className="space-y-1">
        {items.map((p) => (
          <div key={p.dataKey || p.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-secondary">
              <Swatch color={p.color || p.stroke || p.fill || p.payload?.fill} type={p.swatch || 'square'} />
              {p.name}
            </span>
            <span className="font-medium text-ink num">{Array.isArray(p.value) ? p.value.map((v) => valueFormatter(v, p)).join(' – ') : valueFormatter(p.value, p)}</span>
          </div>
        ))}
      </div>
      {footer && <div className="mt-1.5 border-t border-line pt-1.5 text-ink-secondary">{footer(payload)}</div>}
    </div>
  );
}

export function Swatch({ color, type = 'square' }) {
  if (type === 'line') return <span className="inline-block h-0.5 w-3 rounded" style={{ background: color }} aria-hidden="true" />;
  if (type === 'dashed')
    return <span className="inline-block h-0 w-3 border-t-2 border-dashed" style={{ borderColor: color }} aria-hidden="true" />;
  if (type === 'band') return <span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: color, opacity: 0.18 }} aria-hidden="true" />;
  if (type === 'dot') return <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />;
  return <span className="inline-block h-2 w-2 rounded-sm" style={{ background: color }} aria-hidden="true" />;
}

export function ChartLegend({ items, className = '' }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary ${className}`}>
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <Swatch color={it.color} type={it.type} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

/** Wraps a chart with consistent loading / error / empty handling and a fixed height. */
export function ChartFrame({ height = 260, loading, error, onRetry, empty, emptyTitle = 'No data for this selection', emptyDescription, children, ariaLabel }) {
  if (loading) return <ChartSkeleton height={height} />;
  if (error) return <div style={{ minHeight: height }} className="flex items-center justify-center"><ErrorState message={error} onRetry={onRetry} /></div>;
  if (empty)
    return (
      <div style={{ minHeight: height }} className="flex items-center justify-center">
        <EmptyState icon={BarChart3} title={emptyTitle} description={emptyDescription} />
      </div>
    );
  return (
    <div style={{ height }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
