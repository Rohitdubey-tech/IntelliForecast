import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Gauge, Play, RotateCcw } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { forecastAPI, modelsAPI } from '../services/api';
import { errorMessage, useApi } from '../lib/useApi';
import { useWorkspace } from '../context/WorkspaceContext';
import { downloadCsv } from '../lib/download';
import { DASH, fmtCompact, fmtDate, fmtDateShort, fmtDateTime, fmtMonth, fmtNumber, fmtPct, fmtVersion } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  DataTable,
  Delta,
  EmptyState,
  ErrorState,
  PageHeader,
  Segmented,
  Select,
  Skeleton,
  useToast,
} from '../components/ui';
import { ChartFrame, ChartLegend, ChartTooltip, COLORS, chartMargin, cursorLine, gridProps, niceAxis, xAxisProps, yAxisProps } from '../components/charts/ChartKit';

const HORIZONS = [7, 14, 30, 60, 90];
const HISTORY = [14, 30, 60];
const NOT_FORECASTABLE = new Set(['seasonal_naive', 'arima']);

function Controls({ form, setForm, historyDays, setHistoryDays, onRun, onReset, running, models }) {
  const { filters } = useWorkspace();
  const products = useMemo(
    () => filters.products.filter((p) => form.category === 'ALL' || p.category === form.category),
    [filters.products, form.category]
  );
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRun();
        }}
        className="grid grid-cols-1 gap-x-3 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[repeat(6,minmax(0,1fr))_auto]"
      >
        <Select
          label="Category"
          value={form.category}
          onChange={(e) => {
            const category = e.target.value;
            const keep = category === 'ALL' || filters.products.some((p) => p.product_id === form.product_id && p.category === category);
            set({ category, product_id: keep ? form.product_id : 'ALL' });
          }}
          options={[{ value: 'ALL', label: 'All categories' }, ...filters.categories.map((c) => ({ value: c, label: c }))]}
        />
        <Select
          label="Product"
          value={form.product_id}
          onChange={(e) => set({ product_id: e.target.value })}
          options={[
            { value: 'ALL', label: form.category === 'ALL' ? 'All products' : `All in ${form.category}` },
            ...products.map((p) => ({ value: p.product_id, label: `${p.product_name} · ${p.product_id}` })),
          ]}
        />
        <Select
          label="Store"
          value={form.store_id}
          onChange={(e) => set({ store_id: e.target.value })}
          options={[{ value: 'ALL', label: 'All stores' }, ...filters.stores.map((s) => ({ value: s, label: s }))]}
        />
        <Select
          label="Forecast horizon"
          value={form.horizon_days}
          onChange={(e) => set({ horizon_days: Number(e.target.value) })}
          options={HORIZONS.map((d) => ({ value: d, label: `${d} days` }))}
        />
        <Select
          label="History shown"
          value={historyDays}
          onChange={(e) => setHistoryDays(Number(e.target.value))}
          options={HISTORY.map((d) => ({ value: d, label: `Last ${d} days` }))}
        />
        <Select
          label="Model"
          value={form.model_key || ''}
          onChange={(e) => set({ model_key: e.target.value || null })}
          options={[
            { value: '', label: models.best ? `${models.best} (production)` : 'Production model' },
            ...models.options.map((m) => ({ value: m.model_key, label: m.model_name })),
          ]}
        />
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4 xl:col-span-1">
          <Button type="submit" variant="primary" icon={Play} loading={running} className="flex-1 justify-center xl:flex-none">
            Generate
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={onReset} aria-label="Reset filters" title="Reset filters">
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
        <div className="sm:col-span-2 lg:col-span-4 xl:col-span-7">
          <Checkbox
            label="Promotion planned during the forecast window"
            description="Sets the promotional flag on every forecast day; uplift is learned from historical promotions."
            checked={form.promo_future === 1}
            onChange={(v) => set({ promo_future: v ? 1 : 0 })}
          />
        </div>
      </form>
    </Card>
  );
}

function SummaryStrip({ result, modelLabel }) {
  const s = result.summary;
  const peak = result.daily_forecast.reduce((a, b) => (b.predicted_units > (a?.predicted_units ?? -1) ? b : a), null);
  const change = s.historical_avg_daily ? ((s.avg_daily_forecast - s.historical_avg_daily) / s.historical_avg_daily) * 100 : null;
  const items = [
    { label: `Total forecast · ${result.filters.horizon_days}d`, value: `${fmtNumber(s.total_predicted_demand)}`, sub: 'units' },
    {
      label: 'Average per day',
      value: fmtNumber(s.avg_daily_forecast, 1),
      sub: (
        <span className="inline-flex items-center gap-1.5">
          <Delta value={change} goodWhen="neutral" /> vs {fmtNumber(s.historical_avg_daily, 1)} hist. avg
        </span>
      ),
    },
    { label: '95% interval (avg. half-width)', value: `±${fmtPct(s.avg_uncertainty_pct)}`, sub: 'of the point forecast' },
    { label: 'Peak day', value: peak ? fmtNumber(peak.predicted_units) : DASH, sub: peak ? fmtDate(peak.date, { weekday: 'short', month: 'short', day: 'numeric' }) : '' },
    { label: 'Model', value: modelLabel, sub: `v${fmtVersion(result.model_version)}`, small: true },
  ];
  return (
    <Card className="grid grid-cols-2 divide-line sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
      {items.map((it) => (
        <div key={it.label} className="stat-cell min-w-0 px-4 py-3">
          <p className="truncate text-xs text-ink-secondary">{it.label}</p>
          <p className={`mt-0.5 truncate font-semibold text-ink num ${it.small ? 'text-sm leading-7' : 'text-xl'}`}>{it.value}</p>
          <div className="truncate text-xs text-ink-secondary">{it.sub}</div>
        </div>
      ))}
    </Card>
  );
}

function ForecastChart({ result, historyDays, scopeLabel }) {
  const { data, split, last } = useMemo(() => {
    const hist = result.historical.slice(-historyDays).map((h) => ({ date: h.date, actual: h.actual_units }));
    const fc = result.daily_forecast.map((f) => ({ date: f.date, predicted: f.predicted_units, band: [f.lower_bound, f.upper_bound], lower: f.lower_bound, upper: f.upper_bound }));
    if (hist.length && fc.length) {
      const bridge = hist[hist.length - 1];
      bridge.predicted = bridge.actual;
      bridge.band = [bridge.actual, bridge.actual];
    }
    return { data: [...hist, ...fc], split: hist[hist.length - 1]?.date, last: fc[fc.length - 1]?.date };
  }, [result, historyDays]);

  return (
    <Card>
      <CardHeader
        title="Demand forecast"
        description={`${scopeLabel} · ${historyDays} days of actuals and a ${result.filters.horizon_days}-day forecast with 95% prediction interval`}
        actions={
          <ChartLegend
            items={[
              { label: 'Actual', color: COLORS.actual, type: 'line' },
              { label: 'Forecast', color: COLORS.forecast, type: 'dashed' },
              { label: '95% interval', color: COLORS.band, type: 'band' },
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame height={340} empty={!data.length} ariaLabel="Line chart of historical demand followed by forecast with prediction interval">
          <ComposedChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            {split && <ReferenceArea x1={split} x2={last} fill="#F8FAFC" fillOpacity={1} ifOverflow="hidden" />}
            <XAxis dataKey="date" {...xAxisProps} tickFormatter={fmtDateShort} minTickGap={32} />
            <YAxis {...yAxisProps} {...niceAxis(data.flatMap((d) => [d.actual, d.upper]))} tickFormatter={(v) => fmtCompact(v)} />
            <Tooltip
              cursor={cursorLine}
              content={
                <ChartTooltip
                  labelFormatter={(l, pl) => `${fmtDate(l, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}${pl[0]?.payload.actual == null ? ' · forecast' : ''}`}
                  valueFormatter={(v) => fmtNumber(v)}
                  rows={(pl) => {
                    const row = pl[0]?.payload || {};
                    if (row.actual != null) return pl.filter((p) => p.dataKey === 'actual');
                    return [
                      ...pl.filter((p) => p.dataKey === 'predicted'),
                      { dataKey: 'iv', name: '95% interval', value: [row.lower, row.upper], color: COLORS.band, swatch: 'band' },
                    ];
                  }}
                />
              }
            />
            {split && <ReferenceLine x={split} stroke={COLORS.reference} label={{ value: 'Forecast →', position: 'insideTopLeft', fill: COLORS.tick, fontSize: 11, dx: 6 }} />}
            <Area type="monotone" dataKey="band" name="95% interval" stroke="none" fill={COLORS.band} fillOpacity={0.1} isAnimationActive={false} activeDot={false} />
            <Line type="monotone" dataKey="actual" name="Actual" stroke={COLORS.actual} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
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

function ForecastTable({ result, fileStem }) {
  const [grain, setGrain] = useState('daily');
  const rows = grain === 'daily' ? result.daily_forecast : grain === 'weekly' ? result.weekly_forecast : result.monthly_forecast;
  const periodKey = grain === 'daily' ? 'date' : grain === 'weekly' ? 'week' : 'month';
  const fmtPeriod = (r) =>
    grain === 'daily'
      ? fmtDate(r.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      : grain === 'weekly'
      ? `Week of ${fmtDate(r.week)}`
      : fmtMonth(r.month, true);
  const columns = [
    { key: periodKey, header: grain === 'daily' ? 'Date' : grain === 'weekly' ? 'Week' : 'Month', render: (r) => <span className="text-ink num">{fmtPeriod(r)}</span> },
    { key: 'predicted_units', header: 'Forecast', align: 'right', render: (r) => <span className="font-medium text-ink">{fmtNumber(r.predicted_units, 1)}</span> },
    { key: 'lower_bound', header: 'Lower 95%', align: 'right', render: (r) => <span className="text-ink-secondary">{fmtNumber(r.lower_bound, 1)}</span> },
    { key: 'upper_bound', header: 'Upper 95%', align: 'right', render: (r) => <span className="text-ink-secondary">{fmtNumber(r.upper_bound, 1)}</span> },
    {
      key: 'width',
      header: 'Interval',
      align: 'right',
      sortValue: (r) => (r.upper_bound - r.lower_bound) / Math.max(1, r.predicted_units),
      render: (r) => <span className="text-ink-secondary">±{fmtPct(((r.upper_bound - r.lower_bound) / 2 / Math.max(1, r.predicted_units)) * 100)}</span>,
    },
  ];
  const exportRows = () =>
    downloadCsv(
      rows,
      [
        { header: periodKey, key: periodKey },
        { header: 'predicted_units', key: 'predicted_units' },
        { header: 'lower_95', key: 'lower_bound' },
        { header: 'upper_95', key: 'upper_bound' },
      ],
      `${fileStem}_${grain}.csv`
    );
  return (
    <Card>
      <CardHeader
        title="Forecast detail"
        description={`${rows.length} ${grain === 'daily' ? 'days' : grain === 'weekly' ? 'weeks' : 'months'} · weekly and monthly totals sum the daily forecast`}
        border
        actions={
          <>
            <Segmented
              ariaLabel="Granularity"
              value={grain}
              onChange={setGrain}
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
              ]}
            />
            <Button size="sm" icon={Download} onClick={exportRows}>
              Export CSV
            </Button>
          </>
        }
      />
      <DataTable key={grain} rows={rows} columns={columns} rowKey={(r) => r[periodKey]} pageSize={10} dense />
    </Card>
  );
}

function RunHistory({ history, loading, error, reload, productName }) {
  return (
    <Card>
      <CardHeader title="Recent forecast runs" description="Last 25 forecasts generated in this workspace" border />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <DataTable
          loading={loading}
          rows={history}
          rowKey={(r) => r.id}
          pageSize={5}
          dense
          searchKeys={['product_id', 'store_id', 'category', 'model_used', (r) => productName(r.product_id)]}
          searchPlaceholder="Search runs by product, store, category…"
          initialSort={{ key: 'created_at', dir: 'desc' }}
          empty={<EmptyState title="No forecast runs yet" description="Generated forecasts are recorded here." />}
          columns={[
            { key: 'created_at', header: 'Generated', render: (r) => <span className="text-ink-secondary num">{fmtDateTime(r.created_at)}</span> },
            {
              key: 'product_id',
              header: 'Scope',
              render: (r) => (
                <span className="text-ink">
                  {r.product_id === 'ALL' ? 'All products' : productName(r.product_id)}
                  <span className="text-ink-secondary">
                    {' '}
                    · {r.store_id === 'ALL' ? 'all stores' : r.store_id}
                    {r.category !== 'ALL' ? ` · ${r.category}` : ''}
                  </span>
                </span>
              ),
            },
            { key: 'horizon_days', header: 'Horizon', align: 'right', render: (r) => `${r.horizon_days}d` },
            { key: 'total_predicted_demand', header: 'Total forecast', align: 'right', render: (r) => <span className="font-medium text-ink">{fmtNumber(r.total_predicted_demand)}</span> },
            { key: 'model_used', header: 'Model', render: (r) => <span className="text-ink-secondary">{r.model_used}</span> },
          ]}
        />
      )}
    </Card>
  );
}

export default function ForecastingPage() {
  const { prefs, productName, revision } = useWorkspace();
  const { toast } = useToast();
  const initial = { product_id: 'ALL', store_id: 'ALL', category: 'ALL', horizon_days: prefs.defaultHorizon || 30, promo_future: 0, model_key: null };
  const [form, setForm] = useState(initial);
  const [historyDays, setHistoryDays] = useState(30);
  const [state, setState] = useState({ result: null, running: true, error: null, ranWith: null });

  const perf = useApi(() => modelsAPI.performance(), [revision]);
  const history = useApi(() => forecastAPI.history(), [revision]);

  const models = useMemo(() => {
    const p = perf.data;
    if (!p?.trained) return { best: null, options: [], names: {} };
    return {
      best: p.best_model_name,
      options: p.comparison.filter((m) => !NOT_FORECASTABLE.has(m.model_key) && m.model_key !== p.best_model_key),
      names: Object.fromEntries(p.comparison.map((m) => [m.model_key, m.model_name])),
    };
  }, [perf.data]);

  const seq = useRef(0);
  const run = async (params = form, { silent = false } = {}) => {
    const id = ++seq.current;
    setState((s) => ({ ...s, running: true, error: null }));
    try {
      const res = await forecastAPI.generate(params);
      if (id !== seq.current) return; // a newer request superseded this one
      setState({ result: res.data, running: false, error: null, ranWith: params });
      history.reload().catch(() => {});
      if (!silent)
        toast({
          title: 'Forecast generated',
          description: `${fmtNumber(res.data.summary.total_predicted_demand)} units over ${params.horizon_days} days`,
        });
    } catch (err) {
      if (id !== seq.current) return;
      setState((s) => ({ ...s, running: false, error: errorMessage(err, 'Forecast generation failed.') }));
      if (!silent) toast({ tone: 'error', title: 'Forecast failed', description: errorMessage(err) });
    }
  };

  useEffect(() => {
    run(initial, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  const { result, running, error, ranWith } = state;
  const notTrained = error && /train/i.test(error);
  const dirty = ranWith && JSON.stringify(ranWith) !== JSON.stringify(form);
  const scopeLabel = ranWith
    ? [
        ranWith.product_id === 'ALL' ? (ranWith.category === 'ALL' ? 'All products' : `All ${ranWith.category}`) : productName(ranWith.product_id),
        ranWith.store_id === 'ALL' ? 'all stores' : ranWith.store_id,
      ].join(' · ')
    : '';
  const modelLabel = result ? (ranWith?.model_key ? models.names[ranWith.model_key] || result.model_used : result.model_used) : DASH;
  const fileStem = ranWith ? `forecast_${ranWith.product_id}_${ranWith.store_id}_${ranWith.horizon_days}d`.toLowerCase() : 'forecast';

  return (
    <>
      <PageHeader
        title="Demand Forecasting"
        description="Generate model-based demand forecasts by product, category and store."
        meta={dirty && <Badge tone="warning" dot>Filters changed — generate to update</Badge>}
      />

      <div className="space-y-4">
        <Controls
          form={form}
          setForm={setForm}
          historyDays={historyDays}
          setHistoryDays={setHistoryDays}
          onRun={() => run(form)}
          onReset={() => setForm(initial)}
          running={running}
          models={models}
        />

        {notTrained ? (
          <Card>
            <EmptyState
              icon={Gauge}
              title="Train a model to start forecasting"
              description="Forecasts are produced by the production model. Train and compare models first."
              action={
                <Button as={Link} to="/models" variant="primary" size="sm">
                  Go to model performance
                </Button>
              }
            />
          </Card>
        ) : error && !result ? (
          <Card>
            <ErrorState message={error} onRetry={() => run(form)} />
          </Card>
        ) : !result ? (
          <>
            <Skeleton className="h-[74px] rounded-lg" />
            <Card className="p-4">
              <Skeleton className="mb-4 h-4 w-48" />
              <Skeleton className="h-[320px]" />
            </Card>
          </>
        ) : (
          <div className={`space-y-4 transition-opacity duration-150 ${running ? 'opacity-60' : ''}`} aria-busy={running}>
            {error && (
              <p role="alert" className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-ink">
                {error} Showing the previous forecast.
              </p>
            )}
            <SummaryStrip result={result} modelLabel={modelLabel} />
            <ForecastChart result={result} historyDays={historyDays} scopeLabel={scopeLabel} />
            <ForecastTable result={result} fileStem={fileStem} />
          </div>
        )}

        <RunHistory history={history.data?.history || []} loading={history.loading && !history.data} error={history.error} reload={history.reload} productName={productName} />
      </div>
    </>
  );
}
