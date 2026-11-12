import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, PackageCheck, RefreshCw } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { inventoryAPI } from '../services/api';
import { errorMessage } from '../lib/useApi';
import { useWorkspace } from '../context/WorkspaceContext';
import { downloadCsv } from '../lib/download';
import { fmtCompact, fmtCurrency, fmtNumber, fmtPct } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  INVENTORY_ACTION,
  Input,
  KpiCard,
  PageHeader,
  Segmented,
  Select,
  Skeleton,
  StatusDot,
  useToast,
} from '../components/ui';
import { ChartFrame, ChartLegend, ChartTooltip, CATEGORICAL, COLORS, cursorBar, gridProps, niceAxis, niceTicks, xAxisProps, yAxisProps } from '../components/charts/ChartKit';
import HBarList from '../components/charts/HBarList';

const DEFAULT_POLICY = { lead_time_days: 7, ordering_cost: 50, holding_cost_per_unit: 2.5, service_level: 0.95 };
const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'reorder', label: 'Needs reorder' },
  { value: 'over', label: 'Overstocked' },
  { value: 'ok', label: 'Healthy' },
];
const matchStatus = (item, f) =>
  f === 'all' ||
  (f === 'reorder' && (item.action === 'REORDER NOW' || item.action === 'SCHEDULE REORDER')) ||
  (f === 'over' && item.action === 'REDUCE / PROMOTE') ||
  (f === 'ok' && item.action === 'OPTIMAL');

function PolicyPanel({ policy, setPolicy, onApply, running, dirty, applied }) {
  const set = (k) => (e) => setPolicy((p) => ({ ...p, [k]: Number(e.target.value) }));
  const valid =
    policy.lead_time_days >= 1 && policy.lead_time_days <= 90 && policy.ordering_cost > 0 && policy.holding_cost_per_unit > 0;
  return (
    <Card>
      <CardHeader
        title="Stock policy"
        description="Safety stock, reorder points and order quantities are recomputed for every SKU from these assumptions."
        actions={
          applied && !dirty ? (
            <Badge tone="neutral">Applied</Badge>
          ) : dirty ? (
            <Badge tone="warning" dot>
              Unapplied changes
            </Badge>
          ) : null
        }
      />
      <form
        className="grid grid-cols-1 gap-3 px-4 pb-4 pt-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onApply();
        }}
      >
        <Input label="Supplier lead time" type="number" min={1} max={90} value={policy.lead_time_days} onChange={set('lead_time_days')} suffix="days" />
        <Input label="Ordering cost" type="number" min={1} step="1" value={policy.ordering_cost} onChange={set('ordering_cost')} prefix="$" suffix="/ order" />
        <Input label="Holding cost" type="number" min={0.1} step="0.1" value={policy.holding_cost_per_unit} onChange={set('holding_cost_per_unit')} prefix="$" suffix="/ unit·yr" />
        <Select
          label="Target service level"
          value={policy.service_level}
          onChange={set('service_level')}
          options={[
            { value: 0.9, label: '90% · z = 1.28' },
            { value: 0.95, label: '95% · z = 1.65' },
            { value: 0.98, label: '98% · z = 2.05' },
            { value: 0.99, label: '99% · z = 2.33' },
          ]}
        />
        <div className="flex items-end gap-2">
          <Button type="submit" variant="primary" icon={RefreshCw} loading={running} disabled={!valid} className="flex-1 justify-center lg:flex-none">
            Recalculate
          </Button>
          <Button type="button" variant="ghost" onClick={() => setPolicy(DEFAULT_POLICY)}>
            Defaults
          </Button>
        </div>
      </form>
    </Card>
  );
}

function StockVsRop({ items, loading }) {
  const data = [...items].sort((a, b) => a.product_id.localeCompare(b.product_id));
  const ticks = niceTicks(Math.max(0, ...data.map((d) => Math.max(d.current_inventory, d.reorder_point))));
  return (
    <Card className="xl:col-span-7">
      <CardHeader
        title="On-hand stock vs. reorder point"
        description="Units across all stores. A SKU should be reordered once on-hand falls to its reorder point."
        actions={
          <ChartLegend
            items={[
              { label: 'On hand', color: CATEGORICAL[0] },
              { label: 'Reorder point', color: CATEGORICAL[1] },
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame height={280} loading={loading} empty={!data.length} ariaLabel="Grouped bar chart of on-hand stock and reorder point per SKU">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="product_id" {...xAxisProps} interval={0} tick={{ ...xAxisProps.tick, fontSize: 10 }} />
            <YAxis {...yAxisProps} ticks={ticks} domain={[0, ticks[ticks.length - 1]]} tickFormatter={(v) => fmtCompact(v)} />
            <Tooltip
              cursor={cursorBar}
              content={
                <ChartTooltip
                  labelFormatter={(l, pl) => `${pl[0]?.payload.product_name} · ${l}`}
                  valueFormatter={(v) => `${fmtNumber(v)} units`}
                  footer={(pl) => {
                    const r = pl[0]?.payload;
                    return r ? `${fmtNumber(r.days_of_inventory, 1)} days of cover · ${(INVENTORY_ACTION[r.action] || {}).label}` : null;
                  }}
                />
              }
            />
            <Bar dataKey="current_inventory" name="On hand" fill={CATEGORICAL[0]} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            <Bar dataKey="reorder_point" name="Reorder point" fill={CATEGORICAL[1]} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function StockoutProbability({ items, loading, lead }) {
  const rows = [...items]
    .sort((a, b) => b.stockout_probability_pct - a.stockout_probability_pct || a.days_of_inventory - b.days_of_inventory)
    .map((i) => ({
      key: i.product_id,
      label: i.product_name,
      sub: `${i.product_id} · ${fmtNumber(i.days_of_inventory, 1)} days cover`,
      value: i.stockout_probability_pct,
      display: i.stockout_probability_pct < 0.1 ? '<0.1%' : fmtPct(i.stockout_probability_pct),
      color: i.stockout_probability_pct >= 50 ? COLORS.danger : i.stockout_probability_pct >= 5 ? COLORS.warning : COLORS.success,
    }));
  return (
    <Card className="xl:col-span-5">
      <CardHeader title="Stock-out probability" description={`Chance that demand over the ${lead}-day lead time exceeds on-hand stock (normal approximation)`} />
      <CardBody>
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-7" />
            ))}
          </div>
        ) : rows.length ? (
          <HBarList rows={rows} max={100} labelWidth="w-36 sm:w-44" />
        ) : (
          <EmptyState title="No SKUs" />
        )}
      </CardBody>
    </Card>
  );
}

function AlertsCard({ alerts, productName }) {
  return (
    <Card>
      <CardHeader title="Reorder alerts" description="SKUs at or near their reorder point, and SKUs holding excess stock" actions={<Badge>{alerts.length}</Badge>} border />
      {alerts.length === 0 ? (
        <EmptyState icon={PackageCheck} title="No open alerts" description="All SKUs are within policy for the current assumptions." />
      ) : (
        <ul className="divide-y divide-line-soft">
          {alerts.map((a) => {
            const over = a.type === 'OVERSTOCK_RISK';
            return (
              <li key={a.id} className="row-hover flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusDot tone={over ? 'accent' : a.severity === 'HIGH' ? 'danger' : 'warning'}>
                      <span className="font-medium">{productName(a.product_id)}</span>
                    </StatusDot>
                    <Badge tone={over ? 'accent' : a.severity === 'HIGH' ? 'danger' : 'warning'}>
                      {over ? 'Overstock' : a.severity === 'HIGH' ? 'Stock-out · high' : 'Stock-out · medium'}
                    </Badge>
                  </div>
                  <p className="mt-1 pl-3.5 text-xs text-ink-secondary">{a.message}</p>
                </div>
                <div className="shrink-0 pl-3.5 text-left sm:pl-0 sm:text-right">
                  <p className="text-2xs text-ink-secondary">{over ? 'Suggested action' : 'Suggested order'}</p>
                  <p className="text-sm font-medium text-ink num">{over ? 'Promote / markdown' : `${fmtNumber(a.recommended_qty)} units`}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export default function InventoryPage() {
  const { productName } = useWorkspace();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [policy, setPolicy] = useState(DEFAULT_POLICY);
  const [applied, setApplied] = useState(null);
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [status, setStatus] = useState('all');
  const highlight = params.get('sku');

  const seq = useRef(0);
  const run = async (p, { silent } = {}) => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await inventoryAPI.optimize(p);
      if (id !== seq.current) return;
      setState({ data: res.data, loading: false, error: null });
      setApplied(p);
      if (!silent) {
        toast({ title: 'Stock policy recalculated', description: `${res.data.summary.total_skus} SKUs · ${res.data.alerts.length} alerts` });
      }
    } catch (err) {
      if (id !== seq.current) return;
      setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
      if (!silent) toast({ tone: 'error', title: 'Recalculation failed', description: errorMessage(err) });
    }
  };

  // Initial load
  useEffect(() => {
    run(DEFAULT_POLICY, { silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data, loading, error } = state;
  const items = data?.items || [];
  const counts = useMemo(
    () => ({
      reorder: items.filter((i) => matchStatus(i, 'reorder')).length,
      over: items.filter((i) => matchStatus(i, 'over')).length,
      ok: items.filter((i) => matchStatus(i, 'ok')).length,
      reorderUnits: items.reduce((s, i) => s + (i.recommended_reorder_qty || 0), 0),
      overValue: items.filter((i) => matchStatus(i, 'over')).reduce((s, i) => s + i.inventory_value, 0),
      avgCover: items.length ? items.reduce((s, i) => s + Math.min(i.days_of_inventory, 365), 0) / items.length : null,
    }),
    [items]
  );
  const filtered = items.filter((i) => matchStatus(i, status));
  const dirty = applied && JSON.stringify(applied) !== JSON.stringify(policy);
  const firstLoad = loading && !data;

  const exportCsv = () =>
    downloadCsv(
      filtered,
      [
        { header: 'product_id', key: 'product_id' },
        { header: 'product_name', key: 'product_name' },
        { header: 'category', key: 'category' },
        { header: 'on_hand', key: 'current_inventory' },
        { header: 'days_of_cover', key: 'days_of_inventory' },
        { header: 'avg_daily_demand', key: 'avg_daily_demand' },
        { header: 'safety_stock', key: 'safety_stock' },
        { header: 'reorder_point', key: 'reorder_point' },
        { header: 'eoq', key: 'eoq' },
        { header: 'suggested_order', key: 'recommended_reorder_qty' },
        { header: 'stockout_probability_pct', key: 'stockout_probability_pct' },
        { header: 'status', value: (r) => (INVENTORY_ACTION[r.action] || {}).label },
      ],
      `inventory_policy_${applied?.lead_time_days ?? 7}d_${Math.round((applied?.service_level ?? 0.95) * 100)}sl.csv`
    );

  return (
    <>
      <PageHeader title="Inventory Analytics" description="Stock positions, reorder points and stock-out exposure for every SKU." />

      <div className="space-y-4">
        <PolicyPanel policy={policy} setPolicy={setPolicy} onApply={() => run(policy)} running={loading && !!data} dirty={dirty} applied={!!applied} />

        {error && !data ? (
          <Card>
            <ErrorState message={error} onRetry={() => run(policy, { silent: true })} />
          </Card>
        ) : (
          <div className={`space-y-4 transition-opacity duration-150 ${loading && data ? 'opacity-60' : ''}`}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard loading={firstLoad} label="Inventory value" value={fmtCurrency(data?.summary.total_inventory_value, { compact: true })} comparison={`${data?.summary.total_skus ?? 0} SKUs on hand`} />
              <KpiCard
                loading={firstLoad}
                label="Needs reorder"
                value={fmtNumber(counts.reorder)}
                unit="SKUs"
                comparison={counts.reorder ? `${fmtNumber(counts.reorderUnits)} units suggested` : 'No orders required'}
              />
              <KpiCard loading={firstLoad} label="Overstocked" value={fmtNumber(counts.over)} unit="SKUs" comparison={counts.over ? `${fmtCurrency(counts.overValue, { compact: true })} tied up` : 'No excess stock'} />
              <KpiCard loading={firstLoad} label="Average days of cover" value={fmtNumber(counts.avgCover, 1)} unit="days" comparison={`Lead time ${applied?.lead_time_days ?? 7} days`} />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <StockVsRop items={items} loading={firstLoad} />
              <StockoutProbability items={items} loading={firstLoad} lead={applied?.lead_time_days ?? 7} />
            </div>

            <Card>
              <CardHeader
                title="SKU inventory positions"
                description="Safety stock = z · σ · √lead time; reorder point = lead-time demand + safety stock; EOQ = √(2DS/H)."
                border
              />
              <DataTable
                loading={firstLoad}
                rows={filtered}
                rowKey={(r) => r.product_id}
                selectedKey={highlight}
                pageSize={10}
                searchKeys={['product_id', 'product_name', 'category']}
                searchPlaceholder="Search SKU, product or category…"
                toolbar={
                  <>
                    <Segmented
                      ariaLabel="Filter by status"
                      value={status}
                      onChange={setStatus}
                      options={STATUS_FILTERS.map((f) => ({ ...f, label: f.value === 'all' ? `All ${items.length}` : `${f.label} ${counts[f.value] ?? ''}` }))}
                    />
                    <Button size="sm" icon={Download} onClick={exportCsv} disabled={!filtered.length}>
                      Export
                    </Button>
                  </>
                }
                empty={<EmptyState title="No SKUs in this status" description="Try a different status filter." />}
                columns={[
                  {
                    key: 'product_name',
                    header: 'Product',
                    render: (r) => (
                      <div>
                        <p className="font-medium text-ink">{r.product_name}</p>
                        <p className="text-2xs text-ink-secondary">
                          {r.product_id} · {r.category}
                        </p>
                      </div>
                    ),
                  },
                  { key: 'current_inventory', header: 'On hand', align: 'right', render: (r) => fmtNumber(r.current_inventory) },
                  {
                    key: 'days_of_inventory',
                    header: 'Cover',
                    align: 'right',
                    render: (r) => <span className={r.days_of_inventory <= (applied?.lead_time_days ?? 7) ? 'font-medium text-danger-ink' : ''}>{fmtNumber(r.days_of_inventory, 1)}d</span>,
                  },
                  { key: 'safety_stock', header: 'Safety', align: 'right', render: (r) => fmtNumber(r.safety_stock) },
                  { key: 'reorder_point', header: 'Reorder at', align: 'right', render: (r) => fmtNumber(r.reorder_point) },
                  { key: 'eoq', header: 'EOQ', align: 'right', render: (r) => fmtNumber(r.eoq) },
                  {
                    key: 'recommended_reorder_qty',
                    header: 'Order qty',
                    align: 'right',
                    render: (r) => (r.recommended_reorder_qty > 0 ? <span className="font-medium text-ink">{fmtNumber(r.recommended_reorder_qty)}</span> : <span className="text-ink-muted">—</span>),
                  },
                  {
                    key: 'stockout_probability_pct',
                    header: 'P(stock-out)',
                    align: 'right',
                    render: (r) => (r.stockout_probability_pct < 0.1 ? <span className="text-ink-secondary">&lt;0.1%</span> : fmtPct(r.stockout_probability_pct)),
                  },
                  {
                    key: 'action',
                    header: 'Status',
                    sortValue: (r) => ['REORDER NOW', 'SCHEDULE REORDER', 'REDUCE / PROMOTE', 'OPTIMAL'].indexOf(r.action),
                    render: (r) => {
                      const a = INVENTORY_ACTION[r.action] || INVENTORY_ACTION.OPTIMAL;
                      return <StatusDot tone={a.tone}>{a.label}</StatusDot>;
                    },
                  },
                ]}
              />
            </Card>

            {data && <AlertsCard alerts={data.alerts} productName={productName} />}
          </div>
        )}
      </div>
    </>
  );
}
