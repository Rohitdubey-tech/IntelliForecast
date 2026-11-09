import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Gauge, PackageCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardAPI, edaAPI, inventoryAPI, modelsAPI } from '../services/api';
import { useApi } from '../lib/useApi';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  DASH,
  fmtCompact,
  fmtCurrency,
  fmtDate,
  fmtDateShort,
  fmtMonth,
  fmtNumber,
  fmtPct,
  fmtRange,
  fmtSigned,
} from '../lib/format';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  Delta,
  EmptyState,
  ErrorState,
  INVENTORY_ACTION,
  KpiCard,
  Meter,
  PageHeader,
  Segmented,
  Skeleton,
  StatusDot,
} from '../components/ui';
import {
  ChartFrame,
  ChartLegend,
  ChartTooltip,
  COLORS,
  chartMargin,
  cursorBar,
  cursorLine,
  gridProps,
  niceAxis,
  xAxisProps,
  yAxisProps,
} from '../components/charts/ChartKit';
import Sparkline from '../components/charts/Sparkline';
import HBarList from '../components/charts/HBarList';

const STATUS_COLOR = { danger: COLORS.danger, warning: COLORS.warning, success: COLORS.success, accent: COLORS.primary };

function KpiRow({ dash, sparkData, loading }) {
  const p = dash?.period;
  const k = dash?.kpis;
  const hist = dash?.historical_vs_predicted || [];
  const actual30 = hist.reduce((s, r) => s + (r.historical || 0), 0);
  const forecastSeries = hist.filter((r) => r.predicted != null);
  const fcDelta = actual30 > 0 && k ? ((k.forecasted_demand_30d - actual30) / actual30) * 100 : null;
  const acc = p?.forecast_accuracy_pct;
  const base = p?.forecast_accuracy_meta?.baseline_accuracy;
  const riskNow = p?.stockout_risk_pct;
  const riskPrev = p?.stockout_risk_pct_previous;
  const prevLabel = p ? `prior ${p.period_days}d` : 'prior period';

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 sm:[&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
      <KpiCard
        loading={loading}
        label="Total revenue"
        value={fmtCurrency(p?.current.revenue, { compact: true })}
        delta={<Delta value={p?.change_pct.revenue} />}
        comparison={`vs ${fmtCurrency(p?.previous.revenue, { compact: true })} ${prevLabel}`}
        footer={<Sparkline data={sparkData} dataKey="revenue" />}
      />
      <KpiCard
        loading={loading}
        label="Forecast demand · next 30d"
        value={fmtCompact(k?.forecasted_demand_30d)}
        unit="units"
        delta={<Delta value={fcDelta} goodWhen="neutral" />}
        comparison={`vs ${fmtCompact(actual30)} actual, last 30d`}
        footer={<Sparkline data={forecastSeries} dataKey="predicted" />}
      />
      <KpiCard
        loading={loading}
        label="Forecast accuracy"
        title="100 − WAPE of the production model on the chronological hold-out set"
        value={acc != null ? fmtPct(acc) : DASH}
        delta={acc != null && base != null ? <Delta value={acc - base} format={(v) => `${v.toFixed(1)} pts`} /> : null}
        comparison={acc == null ? 'No trained model' : base != null ? 'vs seasonal-naive baseline' : p?.forecast_accuracy_meta?.model_name}
        footer={
          acc != null ? (
            <div className="pt-2.5">
              <Meter value={acc} marker={base} label="Forecast accuracy" />
              <p className="mt-1.5 truncate text-2xs text-ink-secondary">{p.forecast_accuracy_meta.model_name} · 100 − WAPE</p>
            </div>
          ) : (
            <Link to="/models" className="text-xs font-medium text-accent transition-colors hover:text-accent-hover hover:underline">
              Train models →
            </Link>
          )
        }
      />
      <KpiCard
        loading={loading}
        label="Inventory turnover"
        title="Units sold ÷ average on-hand units in the period, annualised"
        value={p ? `${fmtNumber(p.current.inventory_turnover, 1)}×` : DASH}
        unit="/ yr"
        delta={<Delta value={p?.change_pct.inventory_turnover} />}
        comparison={`vs ${fmtNumber(p?.previous.inventory_turnover, 1)}× ${prevLabel}`}
        footer={<p className="truncate pt-2.5 text-2xs text-ink-secondary">Units sold ÷ avg. stock, per year</p>}
      />
      <KpiCard
        loading={loading}
        label="Stock-out risk"
        title="Share of SKUs whose on-hand stock is at or below the reorder point"
        value={riskNow != null ? fmtPct(riskNow, 0) : DASH}
        unit="of SKUs"
        delta={riskNow != null && riskPrev != null ? <Delta value={riskNow - riskPrev} goodWhen="down" format={(v) => `${Math.abs(v).toFixed(1)} pts`} /> : null}
        comparison={riskPrev != null ? `vs ${fmtPct(riskPrev, 0)} at ${prevLabel} end` : undefined}
        footer={
          <p className="truncate pt-2.5 text-2xs text-ink-secondary num">
            {k ? `${k.high_stockout_skus} of ${k.total_products} SKUs at or below reorder point` : DASH}
          </p>
        }
      />
    </div>
  );
}

function DemandOutlook({ dash, loading, error, reload }) {
  const { chart, splitDate, lastDate } = useMemo(() => {
    const rows = (dash?.historical_vs_predicted || []).map((r) => ({ ...r }));
    const firstFc = rows.findIndex((r) => r.predicted != null);
    // Bridge the two series so the forecast line starts where actuals end.
    if (firstFc > 0) rows[firstFc - 1].predicted = rows[firstFc - 1].historical;
    return { chart: rows, splitDate: firstFc > 0 ? rows[firstFc - 1].date : null, lastDate: rows[rows.length - 1]?.date };
  }, [dash]);
  const hasForecast = chart.some((r) => r.predicted != null);

  return (
    <Card className="xl:col-span-8">
      <CardHeader
        title="Actual vs. forecasted demand"
        description={hasForecast ? 'Last 30 days of actuals and the production model’s next 30 days, all SKUs and stores' : 'Last 30 days of actual demand'}
        actions={
          <ChartLegend
            items={[
              { label: 'Actual', color: COLORS.actual, type: 'line' },
              ...(hasForecast ? [{ label: 'Forecast', color: COLORS.forecast, type: 'dashed' }] : []),
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame
          height={280}
          loading={loading}
          error={error}
          onRetry={reload}
          empty={!chart.length}
          ariaLabel="Line chart of actual daily demand followed by forecasted daily demand"
        >
          <ComposedChart data={chart} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            {splitDate && <ReferenceArea x1={splitDate} x2={lastDate} fill="#F8FAFC" fillOpacity={1} ifOverflow="hidden" />}
            <XAxis dataKey="date" {...xAxisProps} tickFormatter={fmtDateShort} minTickGap={28} />
            <YAxis {...yAxisProps} {...niceAxis(chart.flatMap((r) => [r.historical, r.predicted]))} tickFormatter={(v) => fmtCompact(v)} />
            <Tooltip
              cursor={cursorLine}
              content={
                <ChartTooltip
                  labelFormatter={(l) => fmtDate(l)}
                  valueFormatter={(v) => `${fmtNumber(v)} units`}
                  rows={(payload) => {
                    const row = payload[0]?.payload || {};
                    return payload.filter((p) => !(p.dataKey === 'predicted' && row.historical != null));
                  }}
                />
              }
            />
            {splitDate && (
              <ReferenceLine
                x={splitDate}
                stroke={COLORS.reference}
                label={{ value: 'Forecast →', position: 'insideTopLeft', fill: COLORS.tick, fontSize: 11, dx: 6 }}
              />
            )}
            <Line type="monotone" dataKey="historical" name="Actual" stroke={COLORS.actual} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
            <Line
              type="monotone"
              dataKey="predicted"
              name="Forecast"
              stroke={COLORS.forecast}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function CategoryPanel({ eda, loading, error, reload, window }) {
  const rows = (eda?.category_performance || []).map((c) => ({
    key: c.category,
    label: c.category,
    value: c.total_revenue,
    display: fmtCurrency(c.total_revenue, { compact: true }),
    extra: `${c.share_pct.toFixed(0)}%`,
  }));
  return (
    <Card className="xl:col-span-4">
      <CardHeader title="Category performance" description={window ? `Revenue and share, ${fmtRange(window.start, window.end)}` : 'Revenue and share of total'} />
      <CardBody>
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-5" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : rows.length ? (
          <HBarList rows={rows} labelWidth="w-28 sm:w-32" />
        ) : (
          <EmptyState title="No sales in this range" />
        )}
      </CardBody>
    </Card>
  );
}

function RevenueTrend({ dash, loading, error, reload }) {
  const data = dash?.revenue_trend || [];
  const latest = data[data.length - 1];
  const prior = data[data.length - 13];
  const yoy = latest && prior?.revenue ? ((latest.revenue - prior.revenue) / prior.revenue) * 100 : null;
  return (
    <Card className="xl:col-span-6">
      <CardHeader
        title="Monthly revenue"
        description={data.length ? `${fmtMonth(data[0].month, true)} – ${fmtMonth(latest.month, true)}, all stores` : 'Revenue by calendar month'}
        actions={
          latest && (
            <div className="text-right">
              <p className="text-sm font-semibold text-ink num">{fmtCurrency(latest.revenue, { compact: true })}</p>
              <p className="text-2xs text-ink-secondary">
                {fmtMonth(latest.month, true)}
                {yoy != null && <span className="num"> · {fmtSigned(yoy, 1, '%')} YoY</span>}
              </p>
            </div>
          )
        }
      />
      <CardBody>
        <ChartFrame height={240} loading={loading} error={error} onRetry={reload} empty={!data.length} ariaLabel="Column chart of revenue by month">
          <BarChart data={data} margin={chartMargin} barCategoryGap="28%">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="month" {...xAxisProps} tickFormatter={(m) => fmtMonth(m)} minTickGap={8} interval="preserveStartEnd" />
            <YAxis {...yAxisProps} {...niceAxis(data.map((d) => d.revenue))} tickFormatter={(v) => fmtCurrency(v, { compact: true, digits: 1 })} width={56} />
            <Tooltip
              cursor={cursorBar}
              content={<ChartTooltip labelFormatter={(m) => fmtMonth(m, true)} valueFormatter={(v, p) => (p.dataKey === 'revenue' ? fmtCurrency(v) : fmtNumber(v))} />}
            />
            <Bar dataKey="revenue" name="Revenue" fill={COLORS.primary} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              {data.map((d, i) => (
                <Cell key={d.month} fill={i === data.length - 1 ? COLORS.primary : '#93B4F5'} />
              ))}
            </Bar>
          </BarChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function Seasonality({ eda, loading, error, reload }) {
  const [mode, setMode] = useState('dow');
  const data = mode === 'dow' ? eda?.day_of_week_pattern || [] : eda?.monthly_seasonality || [];
  const key = mode === 'dow' ? 'day' : 'month';
  const mean = data.length ? data.reduce((s, r) => s + r.avg_units, 0) / data.length : null;
  const peak = data.reduce((a, b) => (b.avg_units > (a?.avg_units ?? -Infinity) ? b : a), null);
  return (
    <Card className="xl:col-span-6">
      <CardHeader
        title="Demand seasonality"
        description={`Average units per SKU-store-day by ${mode === 'dow' ? 'weekday' : 'calendar month'}, full history`}
        actions={
          <Segmented
            ariaLabel="Seasonality granularity"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'dow', label: 'Weekday' },
              { value: 'moy', label: 'Month' },
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame height={240} loading={loading} error={error} onRetry={reload} empty={!data.length} ariaLabel="Column chart of average demand by period">
          <BarChart data={data} margin={chartMargin} barCategoryGap="24%">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey={key} {...xAxisProps} interval={0} />
            <YAxis {...yAxisProps} {...niceAxis(data.map((d) => d.avg_units))} tickFormatter={(v) => fmtCompact(v)} />
            <Tooltip
              cursor={cursorBar}
              content={
                <ChartTooltip
                  valueFormatter={(v) => `${fmtNumber(v, 1)} units`}
                  footer={(pl) => (mean ? `${fmtSigned(((pl[0].value - mean) / mean) * 100, 1, '%')} vs average` : null)}
                />
              }
            />
            {mean != null && <ReferenceLine y={mean} stroke={COLORS.reference} />}
            <Bar dataKey="avg_units" name="Avg. units" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d[key]} fill={peak && d[key] === peak[key] ? COLORS.primary : '#93B4F5'} />
              ))}
            </Bar>
          </BarChart>
        </ChartFrame>
        {peak && mean && (
          <p className="mt-2 text-2xs text-ink-secondary num">
            Peak: <span className="font-medium text-ink">{peak[key]}</span>, {fmtSigned(((peak.avg_units - mean) / mean) * 100, 1, '%')} vs the average (horizontal line).
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function InventoryCover({ inv, loading, error, reload }) {
  const lead = inv?.assumptions?.lead_time_days ?? 7;
  const data = (inv?.items || [])
    .map((i) => ({ ...i, status: INVENTORY_ACTION[i.action] || INVENTORY_ACTION.OPTIMAL }))
    .sort((a, b) => a.days_of_inventory - b.days_of_inventory);
  return (
    <Card className="xl:col-span-6">
      <CardHeader
        title="Inventory cover by SKU"
        description={`Days of average demand covered by on-hand stock · line marks the ${lead}-day lead time`}
        actions={
          inv && (
            <div className="text-right">
              <p className="text-sm font-semibold text-ink num">{fmtCurrency(inv.summary.total_inventory_value, { compact: true })}</p>
              <p className="text-2xs text-ink-secondary">on-hand value</p>
            </div>
          )
        }
      />
      <CardBody>
        <ChartLegend
          className="mb-2"
          items={[
            { label: 'Healthy', color: COLORS.success },
            { label: 'Schedule reorder', color: COLORS.warning },
            { label: 'Reorder now', color: COLORS.danger },
            { label: 'Overstocked', color: COLORS.primary },
          ]}
        />
        <ChartFrame height={Math.max(220, data.length * 26)} loading={loading} error={error} onRetry={reload} empty={!data.length} ariaLabel="Bar chart of days of inventory cover per SKU">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap="30%">
            <CartesianGrid stroke={COLORS.grid} horizontal={false} />
            <XAxis type="number" {...xAxisProps} tickFormatter={(v) => `${v}d`} />
            <YAxis type="category" dataKey="product_id" {...yAxisProps} width={64} interval={0} />
            <Tooltip
              cursor={cursorBar}
              content={
                <ChartTooltip
                  labelFormatter={(l, pl) => `${pl[0]?.payload.product_name} · ${l}`}
                  rows={(pl) => [
                    { ...pl[0], name: 'Days of cover', swatch: 'square' },
                    { dataKey: 'oh', name: 'On hand', value: pl[0].payload.current_inventory, color: 'transparent' },
                    { dataKey: 'st', name: 'Status', value: pl[0].payload.status.label, color: 'transparent' },
                  ]}
                  valueFormatter={(v, p) => (p.dataKey === 'days_of_inventory' ? `${fmtNumber(v, 1)} days` : typeof v === 'number' ? `${fmtNumber(v)} units` : v)}
                />
              }
            />
            <ReferenceLine x={lead} stroke={COLORS.actual} strokeWidth={1} label={{ value: `${lead}d`, position: 'top', fill: COLORS.tick, fontSize: 10 }} />
            <Bar dataKey="days_of_inventory" name="Days of cover" radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.product_id} fill={STATUS_COLOR[d.status.tone]} />
              ))}
            </Bar>
          </BarChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function ErrorDistribution({ evaluation, loading, error }) {
  const hist = evaluation?.residual_histogram || [];
  const s = evaluation?.residual_stats;
  const notTrained = error && /train/i.test(error);
  return (
    <Card className="xl:col-span-6">
      <CardHeader
        title="Forecast error distribution"
        description={
          evaluation
            ? `Actual − predicted units per SKU-store-day, hold-out ${fmtRange(evaluation.test_start, evaluation.test_end)} · ${evaluation.model_name}`
            : 'Residuals of the production model on the hold-out test set'
        }
        actions={
          <Button as={Link} to="/models" size="sm" variant="ghost" iconRight={ArrowRight} className="link-arrow">
            Details
          </Button>
        }
      />
      <CardBody>
        {notTrained ? (
          <EmptyState
            icon={Gauge}
            title="No trained model yet"
            description="Train and compare models to see how forecast errors are distributed."
            action={
              <Button as={Link} to="/models" size="sm" variant="primary">
                Go to model performance
              </Button>
            }
          />
        ) : (
          <>
            <ChartFrame height={210} loading={loading} error={error} empty={!hist.length} ariaLabel="Histogram of forecast residuals">
              <BarChart data={hist} margin={chartMargin} barCategoryGap={2}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="bin_mid" {...xAxisProps} tickFormatter={(v) => fmtCompact(v)} minTickGap={16} />
                <YAxis {...yAxisProps} {...niceAxis(hist.map((h) => h.count))} tickFormatter={(v) => fmtCompact(v)} />
                <Tooltip
                  cursor={cursorBar}
                  content={
                    <ChartTooltip
                      labelFormatter={(_, pl) => `${fmtNumber(pl[0]?.payload.bin_start)} to ${fmtNumber(pl[0]?.payload.bin_end)} units`}
                      valueFormatter={(v) => `${fmtNumber(v)} obs.`}
                    />
                  }
                />
                <Bar dataKey="count" name="Observations" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {hist.map((h) => (
                    <Cell key={h.bin_mid} fill={h.bin_start <= 0 && h.bin_end >= 0 ? COLORS.primary : '#93B4F5'} />
                  ))}
                </Bar>
              </BarChart>
            </ChartFrame>
            {s && (
              <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
                <div>
                  <dt className="text-ink-secondary">Mean error (bias)</dt>
                  <dd className="mt-0.5 font-medium text-ink num">{fmtSigned(s.mean, 1)} units</dd>
                </div>
                <div>
                  <dt className="text-ink-secondary">Std. deviation</dt>
                  <dd className="mt-0.5 font-medium text-ink num">{fmtNumber(s.std, 1)} units</dd>
                </div>
                <div>
                  <dt className="text-ink-secondary">90% of errors within</dt>
                  <dd className="mt-0.5 font-medium text-ink num">
                    {fmtNumber(s.p05)} to {fmtSigned(s.p95, 0)}
                  </dd>
                </div>
              </dl>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}

function TopProducts({ eda, loading, error, reload, window }) {
  const rows = eda?.product_performance || [];
  const total = rows.reduce((s, r) => s + r.total_revenue, 0) || 1;
  return (
    <Card className="xl:col-span-7">
      <CardHeader title="Top products" description={window ? `Ranked by revenue, ${fmtRange(window.start, window.end)}` : 'Ranked by revenue'} />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <DataTable
          loading={loading}
          rows={rows}
          rowKey={(r) => r.product_id}
          pageSize={6}
          dense
          initialSort={{ key: 'total_revenue', dir: 'desc' }}
          columns={[
            {
              key: 'product_name',
              header: 'Product',
              render: (r) => (
                <div className="min-w-0">
                  <p className="font-medium text-ink">{r.product_name}</p>
                  <p className="text-2xs text-ink-secondary">
                    {r.product_id} · {r.category}
                  </p>
                </div>
              ),
            },
            { key: 'total_revenue', header: 'Revenue', align: 'right', render: (r) => fmtCurrency(r.total_revenue) },
            { key: 'total_units', header: 'Units', align: 'right', render: (r) => fmtNumber(r.total_units) },
            {
              key: 'share',
              header: 'Share',
              align: 'right',
              sortValue: (r) => r.total_revenue,
              render: (r) => (
                <div className="flex items-center justify-end gap-2">
                  <div className="hidden h-1.5 w-14 rounded-full bg-subtle sm:block">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(r.total_revenue / total) * 100}%` }} />
                  </div>
                  <span className="w-11 text-right">{fmtPct((r.total_revenue / total) * 100)}</span>
                </div>
              ),
            },
          ]}
        />
      )}
    </Card>
  );
}

function AlertsPanel({ inv, loading }) {
  const { productName } = useWorkspace();
  const alerts = inv?.alerts || [];
  return (
    <Card className="flex flex-col xl:col-span-5">
      <CardHeader
        title="Inventory alerts"
        description="Generated from the default stock policy (7-day lead time, 95% service level)"
        actions={alerts.length > 0 && <Badge tone="neutral">{alerts.length}</Badge>}
      />
      <div className="flex-1">
        {loading ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <EmptyState icon={PackageCheck} title="No open alerts" description="Every SKU is above its reorder point and below the overstock threshold." />
        ) : (
          <ul className="divide-y divide-line-soft">
            {alerts.slice(0, 5).map((a) => {
              const over = a.type === 'OVERSTOCK_RISK';
              return (
                <li key={a.id} className="row-hover flex items-start justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <StatusDot tone={over ? 'accent' : a.severity === 'HIGH' ? 'danger' : 'warning'}>
                        <span className="font-medium">{productName(a.product_id)}</span>
                      </StatusDot>
                      <span className="text-2xs text-ink-secondary">{a.product_id}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 pl-3.5 text-xs text-ink-secondary">{a.message}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-2xs text-ink-secondary">{over ? 'Action' : 'Order'}</p>
                    <p className="text-xs font-medium text-ink num">{over ? 'Markdown' : `${fmtNumber(a.recommended_qty)} u`}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="border-t border-line px-4 py-2.5">
        <Link to="/inventory" className="link-arrow inline-flex items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent-hover">
          View all inventory <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </Card>
  );
}

export default function OverviewPage() {
  const { periodDays, periodLabel, revision } = useWorkspace();
  const dash = useApi(() => dashboardAPI.getSummary(periodDays), [periodDays, revision]);
  const edaWindow = useApi(() => edaAPI.getInsights(periodDays), [periodDays, revision]);
  const edaAll = useApi(() => edaAPI.getInsights(), [revision]);
  const evaluation = useApi(() => modelsAPI.evaluation(), [revision]);
  const inv = useApi(() => inventoryAPI.optimize({}), [revision]);

  const p = dash.data?.period;
  const sparkData = useMemo(() => {
    const e = edaWindow.data;
    if (!e) return [];
    return periodDays > 90 ? e.weekly_demand : e.daily_demand.slice(-periodDays);
  }, [edaWindow.data, periodDays]);

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          p ? (
            <span className="num">
              {periodLabel}: {fmtRange(p.current_start, p.current_end)}, compared with {fmtRange(p.previous_start, p.previous_end)}
            </span>
          ) : (
            'Revenue, demand and inventory health across all stores'
          )
        }
      />

      {dash.error && !dash.data ? (
        <Card>
          <ErrorState message={dash.error} onRetry={dash.reload} />
        </Card>
      ) : (
        <div className="space-y-4">
          <KpiRow dash={dash.data} sparkData={sparkData} loading={dash.loading && !dash.data} />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <DemandOutlook dash={dash.data} loading={dash.loading && !dash.data} error={dash.error} reload={dash.reload} />
            <CategoryPanel eda={edaWindow.data} loading={edaWindow.loading} error={edaWindow.error} reload={edaWindow.reload} window={edaWindow.data?.window} />
            <RevenueTrend dash={dash.data} loading={dash.loading && !dash.data} error={dash.error} reload={dash.reload} />
            <Seasonality eda={edaAll.data} loading={edaAll.loading} error={edaAll.error} reload={edaAll.reload} />
            <InventoryCover inv={inv.data} loading={inv.loading} error={inv.error} reload={inv.reload} />
            <ErrorDistribution evaluation={evaluation.data} loading={evaluation.loading} error={evaluation.error} />
            <TopProducts eda={edaWindow.data} loading={edaWindow.loading} error={edaWindow.error} reload={edaWindow.reload} window={edaWindow.data?.window} />
            <AlertsPanel inv={inv.data} loading={inv.loading} />
          </div>
        </div>
      )}
    </>
  );
}
