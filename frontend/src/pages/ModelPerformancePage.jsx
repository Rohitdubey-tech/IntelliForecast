import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Gauge, History, Play } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { explainabilityAPI, modelsAPI } from '../services/api';
import { errorMessage, useApi } from '../lib/useApi';
import { useWorkspace } from '../context/WorkspaceContext';
import { DASH, fmtCompact, fmtDate, fmtDateShort, fmtDateTime, fmtNumber, fmtPct, fmtRange, fmtSigned, fmtVersion } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  InlineAlert,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
  useToast,
} from '../components/ui';
import { ChartFrame, ChartLegend, ChartTooltip, CATEGORICAL, COLORS, chartMargin, cursorBar, cursorLine, gridProps, niceAxis, xAxisProps, yAxisProps } from '../components/charts/ChartKit';
import HBarList, { DivergingBarList } from '../components/charts/HBarList';

const BASELINES = new Set(['seasonal_naive', 'arima']);

function ProductionSummary({ perf }) {
  const s = perf.split_info || {};
  return (
    <Card>
      <div className="grid grid-cols-1 divide-y divide-line lg:grid-cols-[1.3fr_1fr] lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium text-ink-secondary">Production model</p>
            <Badge tone="success" dot>
              Serving forecasts
            </Badge>
          </div>
          <p className="mt-1 text-xl font-semibold text-ink">{perf.best_model_name}</p>
          <p className="mt-0.5 text-xs text-ink-secondary num">
            v{fmtVersion(perf.version)} · trained {fmtDateTime(perf.trained_at)}
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-secondary">{perf.selection_explanation}</p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-ink-secondary">Chronological split</p>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
            {[
              ['train_rows', '#334155'],
              ['val_rows', '#94A3B8'],
              ['test_rows', COLORS.primary],
            ].map(([k, c]) => (
              <div key={k} style={{ flex: s[k] || 0, background: c }} className="border-r-2 border-surface last:border-0" />
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-xs">
            {[
              ['Train', s.train_rows, s.train_end_date, '#334155'],
              ['Validation', s.val_rows, s.val_end_date, '#94A3B8'],
              ['Test', s.test_rows, s.test_end_date, COLORS.primary],
            ].map(([label, rows, end, c]) => (
              <div key={label}>
                <dt className="flex items-center gap-1.5 text-ink-secondary">
                  <span className="h-2 w-2 rounded-sm" style={{ background: c }} />
                  {label}
                </dt>
                <dd className="mt-0.5 font-medium text-ink num">{fmtNumber(rows)} rows</dd>
                <dd className="text-2xs text-ink-secondary num">to {fmtDate(end)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Card>
  );
}

function MetricTiles({ model, baseline }) {
  const tiles = [
    { k: 'mae', label: 'MAE', unit: 'units', fmt: (v) => fmtNumber(v, 1), lowerBetter: true },
    { k: 'rmse', label: 'RMSE', unit: 'units', fmt: (v) => fmtNumber(v, 1), lowerBetter: true },
    { k: 'mape', label: 'MAPE', fmt: (v) => fmtPct(v, 2), lowerBetter: true, hint: 'non-zero days' },
    { k: 'wape', label: 'WAPE', fmt: (v) => fmtPct(v, 2), lowerBetter: true },
    { k: 'r2', label: 'R²', fmt: (v) => fmtNumber(v, 4), lowerBetter: false },
    { k: 'wf_rmse', label: 'Walk-forward RMSE', unit: 'units', fmt: (v) => fmtNumber(v, 1), lowerBetter: true },
  ];
  return (
    <Card className="grid grid-cols-2 divide-line sm:grid-cols-3 xl:grid-cols-6 xl:divide-x">
      {tiles.map((t) => {
        const v = model?.[t.k];
        const b = baseline?.[t.k];
        const rel = v != null && b ? ((v - b) / Math.abs(b)) * 100 : null;
        const better = rel == null ? null : t.lowerBetter ? rel < 0 : rel > 0;
        return (
          <div key={t.k} className="stat-cell min-w-0 px-4 py-3">
            <p className="truncate text-xs text-ink-secondary">
              {t.label}
              {t.hint && <span className="text-ink-muted"> · {t.hint}</span>}
            </p>
            <p className="mt-0.5 text-xl font-semibold text-ink num">
              {v != null ? t.fmt(v) : DASH}
              {t.unit && v != null && <span className="ml-1 text-xs font-normal text-ink-secondary">{t.unit}</span>}
            </p>
            <p className="truncate text-xs text-ink-secondary num">
              {rel == null ? (
                'No baseline'
              ) : (
                <>
                  <span className={better ? 'text-success-ink' : 'text-danger-ink'}>{fmtSigned(rel, 0, '%')}</span> vs naive
                </>
              )}
            </p>
          </div>
        );
      })}
    </Card>
  );
}

function Leaderboard({ perf, selected, onSelect, scoreable }) {
  const maxRmse = Math.max(...perf.comparison.map((m) => m.rmse));
  return (
    <Card>
      <CardHeader title="Model comparison" description="Out-of-sample metrics on the test split; walk-forward metrics average rolling-origin folds. Select a model to inspect it." border />
      <DataTable
        rows={perf.comparison}
        rowKey={(r) => r.model_key}
        selectedKey={selected}
        onRowClick={(r) => scoreable.has(r.model_key) && onSelect(r.model_key)}
        initialSort={{ key: 'rmse', dir: 'asc' }}
        pageSize={10}
        dense
        columns={[
          {
            key: 'model_name',
            header: 'Model',
            render: (r) => (
              <div className="flex items-center gap-2">
                <span className={`font-medium ${scoreable.has(r.model_key) ? 'text-ink' : 'text-ink-secondary'}`}>{r.model_name}</span>
                {r.model_key === perf.best_model_key && <Badge tone="success">Production</Badge>}
                {BASELINES.has(r.model_key) && <Badge>Baseline</Badge>}
              </div>
            ),
          },
          { key: 'mae', header: 'MAE', align: 'right', render: (r) => fmtNumber(r.mae, 1) },
          {
            key: 'rmse',
            header: 'RMSE',
            align: 'right',
            render: (r) => (
              <span className="inline-flex items-center justify-end gap-2">
                <span className="hidden h-1.5 w-16 rounded-full bg-subtle md:block">
                  <span className="block h-full rounded-full" style={{ width: `${(r.rmse / maxRmse) * 100}%`, background: r.model_key === perf.best_model_key ? COLORS.primary : '#93B4F5' }} />
                </span>
                <span className="font-medium text-ink">{fmtNumber(r.rmse, 1)}</span>
              </span>
            ),
          },
          { key: 'mape', header: 'MAPE', align: 'right', render: (r) => fmtPct(r.mape, 2) },
          { key: 'wape', header: 'WAPE', align: 'right', render: (r) => fmtPct(r.wape, 2) },
          { key: 'r2', header: 'R²', align: 'right', render: (r) => fmtNumber(r.r2, 4) },
          { key: 'wf_rmse', header: 'WF-RMSE', align: 'right', render: (r) => fmtNumber(r.wf_rmse, 1) },
          { key: 'wf_wape', header: 'WF-WAPE', align: 'right', render: (r) => fmtPct(r.wf_wape, 2) },
        ]}
      />
    </Card>
  );
}

function ActualVsPredicted({ ev, loading, error }) {
  return (
    <Card className="xl:col-span-12">
      <CardHeader
        title="Actual vs. predicted on the test period"
        description={ev ? `Daily totals across all SKU-store series, ${fmtRange(ev.test_start, ev.test_end)} · one-step-ahead predictions` : 'Daily totals on the hold-out test period'}
        actions={
          <ChartLegend
            items={[
              { label: 'Actual', color: COLORS.actual, type: 'line' },
              { label: 'Predicted', color: COLORS.forecast, type: 'line' },
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame height={280} loading={loading} error={error} empty={!ev?.daily?.length} ariaLabel="Line chart comparing actual and predicted daily demand on the test set">
          <LineChart data={ev?.daily || []} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="date" {...xAxisProps} tickFormatter={fmtDateShort} minTickGap={36} />
            <YAxis {...yAxisProps} {...niceAxis((ev?.daily || []).flatMap((d) => [d.actual, d.predicted]))} tickFormatter={(v) => fmtCompact(v)} />
            <Tooltip
              cursor={cursorLine}
              content={
                <ChartTooltip
                  labelFormatter={(l) => fmtDate(l, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                  valueFormatter={(v) => fmtNumber(v)}
                  footer={(pl) => {
                    const r = pl[0]?.payload;
                    if (!r) return null;
                    const e = r.actual - r.predicted;
                    return `Error ${fmtSigned(e, 0)} units${r.actual ? ` (${fmtSigned((e / r.actual) * 100, 1, '%')})` : ''}`;
                  }}
                />
              }
            />
            <Line type="monotone" dataKey="actual" name="Actual" stroke={COLORS.actual} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
            <Line type="monotone" dataKey="predicted" name="Predicted" stroke={COLORS.forecast} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
          </LineChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function Residuals({ ev, loading, error }) {
  const hist = ev?.residual_histogram || [];
  const s = ev?.residual_stats;
  const scatter = ev?.residual_scatter || [];
  return (
    <>
      <Card className="xl:col-span-6">
        <CardHeader title="Residual distribution" description="Actual − predicted units per SKU-store-day" />
        <CardBody>
          <ChartFrame height={240} loading={loading} error={error} empty={!hist.length} ariaLabel="Histogram of residuals">
            <BarChart data={hist} margin={chartMargin} barCategoryGap={2}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="bin_mid" {...xAxisProps} tickFormatter={(v) => fmtCompact(v)} minTickGap={16} />
              <YAxis {...yAxisProps} {...niceAxis(hist.map((h) => h.count))} tickFormatter={(v) => fmtCompact(v)} />
              <Tooltip
                cursor={cursorBar}
                content={<ChartTooltip labelFormatter={(_, pl) => `${fmtNumber(pl[0]?.payload.bin_start)} to ${fmtNumber(pl[0]?.payload.bin_end)} units`} valueFormatter={(v) => `${fmtNumber(v)} obs.`} />}
              />
              <Bar dataKey="count" name="Observations" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {hist.map((h) => (
                  <Cell key={h.bin_mid} fill={h.bin_start <= 0 && h.bin_end >= 0 ? COLORS.primary : '#93B4F5'} />
                ))}
              </Bar>
            </BarChart>
          </ChartFrame>
          {s && (
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs sm:grid-cols-4">
              {[
                ['Mean (bias)', `${fmtSigned(s.mean, 1)} u`],
                ['Std. deviation', `${fmtNumber(s.std, 1)} u`],
                ['Median |error|', `${fmtNumber(s.median_abs, 1)} u`],
                ['5th–95th pct.', `${fmtNumber(s.p05)} to ${fmtSigned(s.p95, 0)}`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-ink-secondary">{k}</dt>
                  <dd className="mt-0.5 font-medium text-ink num">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </CardBody>
      </Card>
      <Card className="xl:col-span-6">
        <CardHeader title="Residuals vs. predicted" description={`Random sample of ${fmtNumber(scatter.length)} test observations; points should scatter evenly around zero`} />
        <CardBody>
          <ChartFrame height={290} loading={loading} error={error} empty={!scatter.length} ariaLabel="Scatter plot of residuals against predicted values">
            <ScatterChart margin={{ top: 8, right: 8, bottom: 16, left: 0 }}>
              <CartesianGrid stroke={COLORS.grid} />
              <XAxis
                type="number"
                dataKey="predicted"
                name="Predicted"
                {...xAxisProps}
                tickFormatter={(v) => fmtCompact(v)}
                label={{ value: 'Predicted units', position: 'insideBottom', offset: -10, fill: COLORS.tick, fontSize: 11 }}
              />
              <YAxis type="number" dataKey="residual" name="Residual" {...yAxisProps} {...niceAxis(scatter.map((d) => d.residual))} tickFormatter={(v) => fmtCompact(v)} />
              <ZAxis range={[22, 22]} />
              <ReferenceLine y={0} stroke={COLORS.actual} />
              <Tooltip
                cursor={{ strokeDasharray: '0', stroke: '#CBD5E1' }}
                content={
                  <ChartTooltip
                    rows={(pl) => {
                      const r = pl[0]?.payload || {};
                      return [
                        { dataKey: 'a', name: 'Actual', value: r.actual, color: COLORS.actual },
                        { dataKey: 'p', name: 'Predicted', value: r.predicted, color: COLORS.forecast },
                        { dataKey: 'r', name: 'Residual', value: r.residual, color: 'transparent' },
                      ];
                    }}
                    valueFormatter={(v) => fmtNumber(v, 1)}
                  />
                }
              />
              <Scatter data={scatter} fill={COLORS.primary} fillOpacity={0.35} isAnimationActive={false} />
            </ScatterChart>
          </ChartFrame>
        </CardBody>
      </Card>
    </>
  );
}

function EvaluationTab({ perf, revision }) {
  const scoreable = useMemo(() => new Set(perf.comparison.filter((m) => !BASELINES.has(m.model_key)).map((m) => m.model_key)), [perf]);
  const [selected, setSelected] = useState(perf.best_model_key);
  useEffect(() => setSelected(perf.best_model_key), [perf.best_model_key]);
  const ev = useApi(() => modelsAPI.evaluation(selected), [selected, revision]);
  const model = perf.comparison.find((m) => m.model_key === selected);
  const baseline = perf.comparison.find((m) => m.model_key === 'seasonal_naive');
  const loading = ev.loading;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">{model?.model_name}</h2>
          <p className="text-xs text-ink-secondary">Test-set metrics, compared with the seasonal-naive (lag-7) baseline</p>
        </div>
        <Select
          fieldClassName="w-full sm:w-64"
          aria-label="Model to inspect"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          options={perf.comparison
            .filter((m) => scoreable.has(m.model_key))
            .map((m) => ({ value: m.model_key, label: `${m.model_name}${m.model_key === perf.best_model_key ? ' (production)' : ''}` }))}
        />
      </div>
      <MetricTiles model={model} baseline={baseline} />
      <Leaderboard perf={perf} selected={selected} onSelect={setSelected} scoreable={scoreable} />
      <div className={`grid grid-cols-1 gap-4 xl:grid-cols-12 transition-opacity ${loading && ev.data ? 'opacity-60' : ''}`}>
        <ActualVsPredicted ev={ev.data} loading={loading && !ev.data} error={ev.error} />
        <Residuals ev={ev.data} loading={loading && !ev.data} error={ev.error} />
      </div>
    </div>
  );
}

function AttributionTab({ revision }) {
  const { filters } = useWorkspace();
  const [product, setProduct] = useState('ALL');
  const xai = useApi(() => explainabilityAPI.getForProduct(product), [product, revision]);
  const x = xai.data;
  const global = (x?.global_importance || []).map((g) => ({ key: g.feature, label: g.label, value: g.importance, display: fmtNumber(g.importance, 1) }));
  const local = (x?.local_contributions || []).map((c) => ({ ...c })).sort((a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Feature attribution (SHAP)</h2>
          <p className="text-xs text-ink-secondary">How much each input moved the {x?.model_used || 'production model'}’s prediction, in units</p>
        </div>
        <Select
          fieldClassName="w-full sm:w-72"
          aria-label="Product"
          value={product}
          onChange={(e) => setProduct(e.target.value)}
          options={[{ value: 'ALL', label: 'All products (global sample)' }, ...filters.products.map((p) => ({ value: p.product_id, label: `${p.product_name} · ${p.product_id}` }))]}
        />
      </div>
      {xai.error ? (
        <Card>
          <ErrorState message={xai.error} onRetry={xai.reload} />
        </Card>
      ) : (
        <>
          <Card className={xai.loading && x ? 'opacity-60' : ''}>
            <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-[1fr_auto] md:divide-x md:divide-y-0">
              <div className="p-4">
                <p className="text-xs font-medium text-ink-secondary">Explanation</p>
                {xai.loading && !x ? <Skeleton className="mt-2 h-10" /> : <p className="mt-1 max-w-3xl text-sm leading-6 text-ink">{x?.narrative}</p>}
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 p-4 text-xs md:grid-cols-1">
                {[
                  ['Base value', x?.base_value],
                  ['Prediction', x?.predicted_value],
                  ['Lag & rolling effects', x?.historical_pattern_impact_units, true],
                  ['Promotion effect', x?.promo_impact_units, true],
                ].map(([k, v, signed]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4">
                    <dt className="text-ink-secondary">{k}</dt>
                    <dd className="font-medium text-ink num">{v == null ? DASH : signed ? fmtSigned(v, 1) : fmtNumber(v, 1)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Card>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="Global importance" description="Mean |SHAP value| across sampled predictions" />
              <CardBody>{xai.loading && !x ? <Skeleton className="h-72" /> : <HBarList rows={global} labelWidth="w-36 sm:w-44" />}</CardBody>
            </Card>
            <Card>
              <CardHeader
                title={`Drivers of one prediction · ${x?.product_id === 'ALL' ? 'global sample' : x?.product_id || ''}`}
                description="Contribution of each feature relative to the base value, in units"
                actions={
                  <ChartLegend
                    items={[
                      { label: 'Raises forecast', color: CATEGORICAL[0] },
                      { label: 'Lowers forecast', color: CATEGORICAL[1] },
                    ]}
                  />
                }
              />
              <CardBody>
                {xai.loading && !x ? (
                  <Skeleton className="h-72" />
                ) : (
                  <DivergingBarList
                    posColor={CATEGORICAL[0]}
                    negColor={CATEGORICAL[1]}
                    rows={local.map((c) => ({
                      key: c.feature,
                      label: c.label,
                      value: c.shap_value,
                      display: fmtSigned(c.shap_value, 1),
                      title: `${c.label} = ${fmtNumber(c.value, 2)} → ${fmtSigned(c.shap_value, 1)} units`,
                    }))}
                  />
                )}
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function HistoryTab({ registry, loading }) {
  const series = [...registry].reverse();
  return (
    <div className="space-y-4">
      {series.length > 1 && (
        <Card>
          <CardHeader title="Production RMSE by version" description="Test RMSE of the model selected in each training run" />
          <CardBody>
            <ChartFrame height={220} ariaLabel="Line chart of RMSE across training runs">
              <LineChart data={series} margin={chartMargin}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="version" {...xAxisProps} tickFormatter={(v) => fmtVersion(v).slice(0, 10)} />
                <YAxis {...yAxisProps} tickFormatter={(v) => fmtNumber(v)} domain={['auto', 'auto']} />
                <Tooltip cursor={cursorLine} content={<ChartTooltip labelFormatter={(v) => `v${fmtVersion(v)}`} valueFormatter={(v) => fmtNumber(v, 2)} />} />
                <Line type="monotone" dataKey="rmse" name="RMSE" stroke={COLORS.primary} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: COLORS.primary }} isAnimationActive={false} />
              </LineChart>
            </ChartFrame>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title="Training runs" description="Versioned model bundles in the registry (most recent 20)" border />
        <DataTable
          loading={loading}
          rows={registry}
          rowKey={(r) => r.version}
          pageSize={10}
          initialSort={{ key: 'trained_at', dir: 'desc' }}
          empty={<EmptyState icon={History} title="No training runs yet" description="Each training run is versioned and recorded here." />}
          columns={[
            {
              key: 'version',
              header: 'Version',
              render: (r, i) => <span className="font-medium text-ink num">v{fmtVersion(r.version)}</span>,
            },
            { key: 'trained_at', header: 'Trained', render: (r) => <span className="text-ink-secondary num">{fmtDateTime(r.trained_at)}</span> },
            {
              key: 'best_model_name',
              header: 'Selected model',
              render: (r) => (
                <span className="flex items-center gap-2">
                  {r.best_model_name}
                  {registry[0]?.version === r.version && <Badge tone="success">Current</Badge>}
                </span>
              ),
            },
            { key: 'rmse', header: 'RMSE', align: 'right', render: (r) => fmtNumber(r.rmse, 2) },
            { key: 'wape', header: 'WAPE', align: 'right', render: (r) => fmtPct(r.wape, 2) },
            { key: 'r2', header: 'R²', align: 'right', render: (r) => fmtNumber(r.r2, 4) },
          ]}
        />
      </Card>
    </div>
  );
}

export default function ModelPerformancePage() {
  const { revision, invalidate } = useWorkspace();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'evaluation';
  const perf = useApi(() => modelsAPI.performance(), [revision]);
  const reg = useApi(() => modelsAPI.list(), [revision]);
  const [confirm, setConfirm] = useState(false);
  const [tune, setTune] = useState(true);
  const [training, setTraining] = useState(false);

  const train = async () => {
    setTraining(true);
    try {
      const res = await modelsAPI.train(tune);
      setConfirm(false);
      toast({ title: 'Training complete', description: `${res.data.best_model_name} selected · v${fmtVersion(res.data.version)}` });
      invalidate();
    } catch (err) {
      toast({ tone: 'error', title: 'Training failed', description: errorMessage(err) });
    } finally {
      setTraining(false);
    }
  };

  const p = perf.data;
  const registry = reg.data?.versions || [];

  return (
    <>
      <PageHeader
        title="Model Performance"
        description="Evaluation of the forecasting models on a chronological hold-out set."
        actions={
          <Button variant="primary" icon={Play} onClick={() => setConfirm(true)} loading={training}>
            {training ? 'Training…' : 'Retrain models'}
          </Button>
        }
      />

      <ConfirmDialog
        open={confirm}
        onClose={() => !training && setConfirm(false)}
        onConfirm={train}
        loading={training}
        title="Retrain and compare models?"
        description="Trains Linear Regression, Random Forest, XGBoost, LightGBM and ARIMA on the active dataset. The model with the lowest test RMSE becomes the production model used for all forecasts."
        confirmLabel={training ? 'Training…' : 'Start training'}
      >
        <div className="space-y-3">
          <Checkbox label="Hyperparameter tuning" description="Searches a small grid on the validation split. Slower, usually more accurate." checked={tune} onChange={setTune} />
          {training && <InlineAlert tone="info">Training typically takes one to two minutes. Keep this window open.</InlineAlert>}
        </div>
      </ConfirmDialog>

      {perf.error && !p ? (
        <Card>
          <ErrorState message={perf.error} onRetry={perf.reload} />
        </Card>
      ) : !p ? (
        <div className="space-y-4">
          <Skeleton className="h-36 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
      ) : !p.trained ? (
        <Card>
          <EmptyState
            icon={Gauge}
            title="No trained model yet"
            description="Train and compare models to evaluate accuracy and enable forecasting."
            action={
              <Button variant="primary" size="sm" icon={Play} onClick={() => setConfirm(true)}>
                Train models
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          <ProductionSummary perf={p} />
          <Tabs
            value={tab}
            onChange={(t) => setParams(t === 'evaluation' ? {} : { tab: t }, { replace: true })}
            options={[
              { value: 'evaluation', label: 'Evaluation' },
              { value: 'attribution', label: 'Feature attribution' },
              { value: 'history', label: 'Training history', count: registry.length },
            ]}
          />
          {tab === 'evaluation' && <EvaluationTab perf={p} revision={revision} />}
          {tab === 'attribution' && <AttributionTab revision={revision} />}
          {tab === 'history' && <HistoryTab registry={registry} loading={reg.loading && !reg.data} />}
        </div>
      )}
    </>
  );
}
