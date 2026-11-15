import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { scenarioAPI } from '../services/api';
import { errorMessage } from '../lib/useApi';
import { useWorkspace } from '../context/WorkspaceContext';
import { DASH, fmtCompact, fmtCurrency, fmtNumber, fmtPct, fmtSigned } from '../lib/format';
import { Badge, Button, Card, CardBody, CardHeader, Checkbox, ErrorState, Field, PageHeader, Select, Skeleton, useToast } from '../components/ui';
import { ChartFrame, ChartLegend, ChartTooltip, CATEGORICAL, COLORS, chartMargin, cursorLine, gridProps, xAxisProps, yAxisProps } from '../components/charts/ChartKit';

const DEFAULTS = {
  product_id: 'ALL',
  demand_change_pct: 0,
  price_change_pct: 0,
  promo_active: false,
  supplier_delay_days: 0,
  seasonal_multiplier: 1.0,
  horizon_days: 30,
  base_lead_time_days: 7,
};

const PRESETS = [
  { label: 'Demand surge', patch: { demand_change_pct: 25, promo_active: false, price_change_pct: 0, supplier_delay_days: 0, seasonal_multiplier: 1 } },
  { label: 'Supplier delay', patch: { supplier_delay_days: 14, demand_change_pct: 0, price_change_pct: 0, promo_active: false, seasonal_multiplier: 1 } },
  { label: 'Price cut + promo', patch: { price_change_pct: -10, promo_active: true, demand_change_pct: 0, supplier_delay_days: 0, seasonal_multiplier: 1 } },
  { label: 'Peak season', patch: { seasonal_multiplier: 1.4, demand_change_pct: 0, price_change_pct: 0, promo_active: false, supplier_delay_days: 0 } },
];

function Slider({ label, value, onChange, min, max, step = 1, format }) {
  return (
    <Field label={label} trailing={format(value)}>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} aria-valuetext={format(value)} />
      <div className="mt-1 flex justify-between text-2xs text-ink-muted num">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </Field>
  );
}

function ComparisonTable({ sim }) {
  const b = sim.baseline;
  const s = sim.simulated;
  const rows = [
    { label: 'Average daily demand', b: b.avg_daily_demand, s: s.avg_daily_demand, fmt: (v) => fmtNumber(v, 1), unit: 'units' },
    { label: `Demand over ${sim.scenario_params.horizon_days} days`, b: b.total_demand, s: s.total_demand, fmt: (v) => fmtNumber(v), unit: 'units' },
    { label: 'Projected revenue (unconstrained)', b: b.projected_revenue, s: s.projected_revenue, fmt: (v) => fmtCurrency(v) },
    { label: 'Revenue fulfilled from stock', b: null, s: s.fulfilled_revenue, fmt: (v) => fmtCurrency(v) },
    { label: 'Safety stock', b: b.safety_stock, s: s.safety_stock, fmt: (v) => fmtNumber(v), unit: 'units', invert: true },
    { label: 'Reorder point', b: b.reorder_point, s: s.reorder_point, fmt: (v) => fmtNumber(v), unit: 'units', invert: true },
    { label: 'Stock-out probability', b: b.stockout_probability_pct, s: s.stockout_probability_pct, fmt: (v) => fmtPct(v), pts: true, invert: true },
    { label: 'Potential lost units', b: b.potential_lost_units, s: s.potential_lost_units, fmt: (v) => fmtNumber(v), unit: 'units', invert: true },
    { label: 'Potential lost sales', b: b.potential_lost_sales, s: s.potential_lost_sales, fmt: (v) => fmtCurrency(v), invert: true },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-canvas text-2xs uppercase tracking-[0.04em] text-ink-secondary">
            <th scope="col" className="px-4 py-2 text-left font-medium">Metric</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Baseline</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Scenario</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const diff = r.b != null && r.s != null ? (r.pts ? r.s - r.b : r.b ? ((r.s - r.b) / Math.abs(r.b)) * 100 : null) : null;
            const flat = diff == null || Math.abs(diff) < 0.05;
            const good = flat ? null : r.invert ? diff < 0 : diff > 0;
            return (
              <tr key={r.label} className="border-b border-line-soft last:border-0">
                <th scope="row" className="px-4 py-2.5 text-left font-normal text-ink">
                  {r.label}
                </th>
                <td className="px-3 py-2.5 text-right text-ink-secondary num">{r.b == null ? DASH : r.fmt(r.b)}</td>
                <td className="px-3 py-2.5 text-right font-medium text-ink num">{r.fmt(r.s)}</td>
                <td className={`whitespace-nowrap px-4 py-2.5 text-right num ${good == null ? 'text-ink-secondary' : good ? 'text-success-ink' : 'text-danger-ink'}`}>
                  {diff == null ? DASH : flat ? 'No change' : r.pts ? `${fmtSigned(diff, 1)} pts` : fmtSigned(diff, 1, '%')}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DepletionChart({ sim }) {
  const inv = sim.simulated.current_inventory;
  const h = sim.scenario_params.horizon_days;
  const b = sim.baseline.avg_daily_demand;
  const s = sim.simulated.avg_daily_demand;
  const data = useMemo(
    () => Array.from({ length: h + 1 }, (_, d) => ({ day: d, baseline: Math.max(0, inv - b * d), scenario: Math.max(0, inv - s * d) })),
    [inv, h, b, s]
  );
  const daysB = b > 0 ? inv / b : null;
  const daysS = s > 0 ? inv / s : null;
  return (
    <Card className="2xl:col-span-5">
      <CardHeader
        title="Projected stock depletion"
        description="On-hand units remaining if no replenishment arrives, at each scenario’s average daily demand"
        actions={
          <ChartLegend
            items={[
              { label: 'Baseline', color: '#94A3B8', type: 'line' },
              { label: 'Scenario', color: CATEGORICAL[0], type: 'line' },
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame height={250} ariaLabel="Line chart of projected on-hand stock over the horizon">
          <LineChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="day" {...xAxisProps} tickFormatter={(d) => `D${d}`} minTickGap={20} />
            <YAxis {...yAxisProps} tickFormatter={(v) => fmtCompact(v)} />
            <Tooltip cursor={cursorLine} content={<ChartTooltip labelFormatter={(d) => `Day ${d}`} valueFormatter={(v) => `${fmtNumber(v)} units`} />} />
            <ReferenceLine y={sim.simulated.reorder_point} stroke={COLORS.warning} label={{ value: 'Scenario reorder point', position: 'insideTopRight', fill: COLORS.tick, fontSize: 10 }} />
            <Line type="linear" dataKey="baseline" name="Baseline" stroke="#94A3B8" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="linear" dataKey="scenario" name="Scenario" stroke={CATEGORICAL[0]} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
          </LineChart>
        </ChartFrame>
        <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
          <div>
            <dt className="text-ink-secondary">On hand today</dt>
            <dd className="mt-0.5 font-medium text-ink num">{fmtNumber(inv)} u</dd>
          </div>
          <div>
            <dt className="text-ink-secondary">Runs out · baseline</dt>
            <dd className="mt-0.5 font-medium text-ink num">{daysB ? `day ${fmtNumber(daysB, 1)}` : DASH}</dd>
          </div>
          <div>
            <dt className="text-ink-secondary">Runs out · scenario</dt>
            <dd className="mt-0.5 font-medium text-ink num">{daysS ? `day ${fmtNumber(daysS, 1)}` : DASH}</dd>
          </div>
        </dl>
      </CardBody>
    </Card>
  );
}

export default function ScenarioPlanningPage() {
  const { filters, productName } = useWorkspace();
  const { toast } = useToast();
  const [params, setParams] = useState(DEFAULTS);
  const [state, setState] = useState({ sim: null, loading: true, error: null, ranWith: null });
  const set = (patch) => setParams((p) => ({ ...p, ...patch }));

  const seq = useRef(0);
  const run = async (p = params, { silent } = {}) => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await scenarioAPI.simulate(p);
      if (id !== seq.current) return;
      setState({ sim: res.data, loading: false, error: null, ranWith: p });
      if (!silent) toast({ title: 'Scenario simulated', description: `${p.product_id === 'ALL' ? 'All products' : productName(p.product_id)} · ${p.horizon_days} days` });
    } catch (err) {
      if (id !== seq.current) return;
      setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
      if (!silent) toast({ tone: 'error', title: 'Simulation failed', description: errorMessage(err) });
    }
  };

  useEffect(() => {
    run(DEFAULTS, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { sim, loading, error, ranWith } = state;
  const dirty = ranWith && JSON.stringify(ranWith) !== JSON.stringify(params);
  const s = sim?.simulated;
  const b = sim?.baseline;

  return (
    <>
      <PageHeader
        title="Scenario Planning"
        description="Stress-test demand, pricing, promotions and supplier lead times against current stock."
        meta={dirty && <Badge tone="warning" dot>Assumptions changed — run to update</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card as="aside" className="h-fit xl:sticky xl:top-[72px]">
          <CardHeader title="Assumptions" border />
          <form
            className="space-y-5 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(params);
            }}
          >
            <Select
              label="Product"
              value={params.product_id}
              onChange={(e) => set({ product_id: e.target.value })}
              options={[{ value: 'ALL', label: 'All products' }, ...filters.products.map((p) => ({ value: p.product_id, label: `${p.product_name} · ${p.product_id}` }))]}
            />
            <div>
              <p className="label">Presets</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => set(pr.patch)}
                    className="press h-7 rounded-md border border-line-strong bg-surface px-2 text-xs text-ink hover:border-accent-line hover:bg-accent-soft hover:text-accent"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>
            <Slider label="Demand change" value={params.demand_change_pct} onChange={(v) => set({ demand_change_pct: v })} min={-50} max={100} step={5} format={(v) => fmtSigned(v, 0, '%').replace('−0%', '0%')} />
            <Slider label="Price change" value={params.price_change_pct} onChange={(v) => set({ price_change_pct: v })} min={-50} max={50} step={5} format={(v) => fmtSigned(v, 0, '%')} />
            <Slider label="Seasonal multiplier" value={params.seasonal_multiplier} onChange={(v) => set({ seasonal_multiplier: v })} min={0.5} max={2.5} step={0.05} format={(v) => `${v.toFixed(2)}×`} />
            <Slider label="Supplier delay" value={params.supplier_delay_days} onChange={(v) => set({ supplier_delay_days: v })} min={0} max={60} format={(v) => `${v} days`} />
            <div className="grid grid-cols-2 gap-3">
              <Select label="Horizon" value={params.horizon_days} onChange={(e) => set({ horizon_days: Number(e.target.value) })} options={[7, 14, 30, 60, 90].map((d) => ({ value: d, label: `${d} days` }))} />
              <Select label="Base lead time" value={params.base_lead_time_days} onChange={(e) => set({ base_lead_time_days: Number(e.target.value) })} options={[3, 5, 7, 10, 14, 21, 30].map((d) => ({ value: d, label: `${d} days` }))} />
            </div>
            <Checkbox label="Promotion running" description="Applies the historical promotion uplift for this scope" checked={params.promo_active} onChange={(v) => set({ promo_active: v })} />
            <div className="flex gap-2 border-t border-line pt-4">
              <Button type="submit" variant="primary" icon={Play} loading={loading && !!sim} className="flex-1 justify-center">
                Run scenario
              </Button>
              <Button type="button" variant="ghost" icon={RotateCcw} onClick={() => setParams(DEFAULTS)}>
                Reset
              </Button>
            </div>
            <p className="text-2xs leading-4 text-ink-secondary">Demand responds to price with an assumed elasticity of −0.6. Baseline uses historical average demand for the selected scope.</p>
          </form>
        </Card>

        <div className="min-w-0 space-y-4">
          {error && !sim ? (
            <Card>
              <ErrorState message={error} onRetry={() => run(params)} />
            </Card>
          ) : !sim ? (
            <>
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-80 rounded-lg" />
            </>
          ) : (
            <div className={`space-y-4 transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`}>
              <Card className="grid grid-cols-2 divide-line lg:grid-cols-4 lg:divide-x">
                {[
                  ['Scenario revenue', fmtCurrency(s.projected_revenue, { compact: true }), b.projected_revenue ? fmtSigned(((s.projected_revenue - b.projected_revenue) / b.projected_revenue) * 100, 1, '%') : DASH, s.projected_revenue >= b.projected_revenue],
                  ['Stock-out probability', fmtPct(s.stockout_probability_pct), `${fmtSigned(s.stockout_probability_pct - b.stockout_probability_pct, 1)} pts`, s.stockout_probability_pct <= b.stockout_probability_pct],
                  ['Suggested reorder', `${fmtCompact(s.recommended_reorder_qty)}`, 'units incl. 14 days cover', null],
                  ['Potential lost sales', fmtCurrency(s.potential_lost_sales, { compact: true }), s.potential_lost_units > 0 ? `${fmtNumber(s.potential_lost_units)} units short` : 'Demand covered by stock', s.potential_lost_units === 0],
                ].map(([label, value, sub, good]) => (
                  <div key={label} className="stat-cell min-w-0 px-4 py-3">
                    <p className="truncate text-xs text-ink-secondary">{label}</p>
                    <p className="mt-0.5 text-xl font-semibold text-ink num">{value}</p>
                    <p className={`truncate text-xs num ${good == null ? 'text-ink-secondary' : good ? 'text-success-ink' : 'text-danger-ink'}`}>
                      {sub}
                      {good != null && label !== 'Potential lost sales' && <span className="text-ink-secondary"> vs baseline</span>}
                    </p>
                  </div>
                ))}
              </Card>

              <div className="grid grid-cols-1 gap-4 2xl:grid-cols-12">
                <Card className="2xl:col-span-7">
                  <CardHeader
                    title="Baseline vs. scenario"
                    description={`${ranWith.product_id === 'ALL' ? 'All products' : productName(ranWith.product_id)} · ${ranWith.horizon_days}-day horizon · lead time ${ranWith.base_lead_time_days + ranWith.supplier_delay_days} days`}
                    border
                  />
                  <ComparisonTable sim={sim} />
                </Card>
                <DepletionChart sim={sim} />
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
