import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { dashboardAPI, edaAPI } from '../services/api';
import { useApi } from '../lib/useApi';
import { useWorkspace } from '../context/WorkspaceContext';
import { downloadCsv } from '../lib/download';
import { fmtCompact, fmtCurrency, fmtDate, fmtDateShort, fmtNumber, fmtPct, fmtRange, fmtSigned } from '../lib/format';
import { Button, Card, CardBody, CardHeader, DataTable, Delta, ErrorState, KpiCard, PageHeader, Segmented, Skeleton } from '../components/ui';
import { ChartFrame, ChartTooltip, COLORS, chartMargin, cursorBar, cursorLine, gridProps, niceAxis, xAxisProps, yAxisProps } from '../components/charts/ChartKit';
import HBarList from '../components/charts/HBarList';

function TrendCard({ eda, loading, error, reload, periodDays }) {
  const [measure, setMeasure] = useState('units_sold');
  const weekly = periodDays > 90;
  const data = eda ? (weekly ? eda.weekly_demand.map((w) => ({ ...w, date: w.week })) : eda.daily_demand.slice(-periodDays)) : [];
  const isRev = measure === 'revenue';
  const fmt = (v) => (isRev ? fmtCurrency(v) : `${fmtNumber(v)} units`);
  return (
    <Card className="xl:col-span-8">
      <CardHeader
        title={isRev ? 'Revenue trend' : 'Demand trend'}
        description={`${weekly ? 'Weekly' : 'Daily'} totals, all SKUs and stores`}
        actions={
          <Segmented
            ariaLabel="Measure"
            value={measure}
            onChange={setMeasure}
            options={[
              { value: 'units_sold', label: 'Units' },
              { value: 'revenue', label: 'Revenue' },
            ]}
          />
        }
      />
      <CardBody>
        <ChartFrame height={260} loading={loading} error={error} onRetry={reload} empty={!data.length} ariaLabel={`Area chart of ${weekly ? 'weekly' : 'daily'} ${isRev ? 'revenue' : 'units sold'}`}>
          <AreaChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="date" {...xAxisProps} tickFormatter={fmtDateShort} minTickGap={32} />
            <YAxis {...yAxisProps} {...niceAxis(data.map((d) => d[measure]))} tickFormatter={(v) => (isRev ? fmtCurrency(v, { compact: true, digits: 1 }) : fmtCompact(v))} width={isRev ? 56 : 48} />
            <Tooltip cursor={cursorLine} content={<ChartTooltip labelFormatter={(l) => (weekly ? `Week of ${fmtDate(l)}` : fmtDate(l, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))} valueFormatter={fmt} />} />
            <Area
              type="monotone"
              dataKey={measure}
              name={isRev ? 'Revenue' : 'Units sold'}
              stroke={COLORS.primary}
              strokeWidth={2}
              fill={COLORS.primary}
              fillOpacity={0.08}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function CategoryCard({ eda, loading }) {
  const rows = (eda?.category_performance || []).map((c) => ({
    key: c.category,
    label: c.category,
    sub: `${fmtCompact(c.total_units)} units`,
    value: c.total_revenue,
    display: fmtCurrency(c.total_revenue, { compact: true }),
    extra: `${c.share_pct.toFixed(0)}%`,
  }));
  return (
    <Card className="xl:col-span-4">
      <CardHeader title="Revenue by category" description="Share of revenue in the selected range" />
      <CardBody>{loading ? <Skeleton className="h-60" /> : <HBarList rows={rows} labelWidth="w-28 sm:w-32" />}</CardBody>
    </Card>
  );
}

function CompareBars({ title, description, a, b, aLabel, bLabel, uplift }) {
  const max = Math.max(a || 0, b || 0, 1);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink">{title}</p>
        <Delta value={uplift} format={(v) => `${Math.abs(v).toFixed(1)}%`} goodWhen="neutral" />
      </div>
      <p className="mb-3 text-xs text-ink-secondary">{description}</p>
      {[
        [aLabel, a, '#93B4F5'],
        [bLabel, b, COLORS.primary],
      ].map(([label, v, c]) => (
        <div key={label} className="mb-2 flex items-center gap-3 text-xs">
          <span className="w-20 shrink-0 text-ink-secondary">{label}</span>
          <div className="h-2 flex-1 rounded-sm bg-canvas">
            <div className="h-full rounded-r-[3px]" style={{ width: `${((v || 0) / max) * 100}%`, background: c }} />
          </div>
          <span className="w-16 shrink-0 text-right font-medium text-ink num">{fmtNumber(v, 1)}</span>
        </div>
      ))}
    </div>
  );
}

function DriversCard({ eda, loading }) {
  const p = eda?.promotion_impact;
  const h = eda?.holiday_impact;
  return (
    <Card className="xl:col-span-4">
      <CardHeader title="Demand drivers" description="Average units per SKU-store-day" />
      <CardBody className="space-y-5">
        {loading ? (
          <Skeleton className="h-40" />
        ) : (
          <>
            <CompareBars title="Promotions" description="Days with vs. without an active promotion" a={p?.non_promo_avg} b={p?.promo_avg} aLabel="Regular" bLabel="Promotion" uplift={p?.uplift_pct} />
            <CompareBars title="Holidays" description="Holiday-flagged days vs. other days" a={h?.non_holiday_avg} b={h?.holiday_avg} aLabel="Other days" bLabel="Holiday" uplift={h?.uplift_pct} />
          </>
        )}
      </CardBody>
    </Card>
  );
}

function WeekdayCard({ eda, loading }) {
  const data = eda?.day_of_week_pattern || [];
  const mean = data.length ? data.reduce((s, r) => s + r.avg_units, 0) / data.length : null;
  return (
    <Card className="xl:col-span-4">
      <CardHeader title="Weekday pattern" description="Average units per SKU-store-day" />
      <CardBody>
        <ChartFrame height={210} loading={loading} empty={!data.length} ariaLabel="Column chart of average demand by weekday">
          <BarChart data={data} margin={chartMargin} barCategoryGap="24%">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="day" {...xAxisProps} interval={0} />
            <YAxis {...yAxisProps} {...niceAxis(data.map((d) => d.avg_units))} tickFormatter={(v) => fmtCompact(v)} width={40} />
            <Tooltip cursor={cursorBar} content={<ChartTooltip valueFormatter={(v) => `${fmtNumber(v, 1)} units`} footer={(pl) => (mean ? `${fmtSigned(((pl[0].value - mean) / mean) * 100, 1, '%')} vs average` : null)} />} />
            {mean != null && <ReferenceLine y={mean} stroke={COLORS.reference} />}
            <Bar dataKey="avg_units" name="Avg. units" fill={COLORS.primary} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

function DistributionCard({ eda, loading }) {
  const data = eda?.sales_distribution || [];
  return (
    <Card className="xl:col-span-4">
      <CardHeader title="Daily units distribution" description="SKU-store-days by units sold" />
      <CardBody>
        <ChartFrame height={210} loading={loading} empty={!data.length} ariaLabel="Histogram of units sold per SKU-store-day">
          <BarChart data={data} margin={chartMargin} barCategoryGap={2}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="range" {...xAxisProps} tickFormatter={(r) => fmtCompact(Number(String(r).split('-')[0]))} minTickGap={10} />
            <YAxis {...yAxisProps} {...niceAxis(data.map((d) => d.count))} tickFormatter={(v) => fmtCompact(v)} width={40} />
            <Tooltip cursor={cursorBar} content={<ChartTooltip labelFormatter={(l) => `${String(l).replace('-', ' – ')} units`} valueFormatter={(v) => `${fmtNumber(v)} days`} />} />
            <Bar dataKey="count" name="SKU-store-days" fill={COLORS.primary} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ChartFrame>
      </CardBody>
    </Card>
  );
}

// Diverging blue ↔ orange with a neutral midpoint.
function corrColor(v) {
  const a = Math.min(1, Math.abs(v));
  if (a < 0.05) return '#F8FAFC';
  const [r, g, b] = v > 0 ? [37, 99, 235] : [235, 104, 52];
  return `rgba(${r}, ${g}, ${b}, ${0.08 + a * 0.72})`;
}
const CORR_LABEL = { units_sold: 'Units sold', unit_price: 'Unit price', inventory_level: 'Inventory', promotional_flag: 'Promotion', day_of_week: 'Weekday', month: 'Month' };
const CORR_SHORT = { units_sold: 'Units', unit_price: 'Price', inventory_level: 'Stock', promotional_flag: 'Promo', day_of_week: 'Wkday', month: 'Month' };

function CorrelationCard({ eda, loading }) {
  const m = eda?.correlation_matrix;
  return (
    <Card className="xl:col-span-4">
      <CardHeader title="Correlation matrix" description="Pearson r between numeric drivers" />
      <CardBody>
        {loading || !m ? (
          <Skeleton className="h-52" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-2xs">
              <thead>
                <tr>
                  <th className="sr-only">Variable</th>
                  {m.columns.map((c) => (
                    <th key={c} scope="col" title={CORR_LABEL[c]} className="pb-1 text-center font-medium text-ink-secondary">
                      {CORR_SHORT[c] || c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.values.map((row, i) => (
                  <tr key={m.columns[i]}>
                    <th scope="row" className="whitespace-nowrap pr-1.5 text-left font-medium text-ink-secondary">
                      {CORR_LABEL[m.columns[i]] || m.columns[i]}
                    </th>
                    {row.map((v, j) => {
                      // A zero diagonal means the variable is constant in this window, so r is undefined.
                      const undefinedR = m.values[i][i] === 0 || m.values[j][j] === 0;
                      return (
                        <td
                          key={j}
                          title={undefinedR ? `${CORR_LABEL[m.columns[i]]} or ${CORR_LABEL[m.columns[j]]} is constant in this range` : `${CORR_LABEL[m.columns[i]]} × ${CORR_LABEL[m.columns[j]]}: r = ${v.toFixed(3)}`}
                          className={`h-7 min-w-[34px] cursor-default rounded-sm text-center transition-shadow duration-100 hover:ring-2 hover:ring-ink/25 num ${undefinedR ? 'text-ink-muted' : Math.abs(v) > 0.55 ? 'text-white' : 'text-ink'}`}
                          style={{ background: undefinedR ? '#F8FAFC' : corrColor(v) }}
                        >
                          {undefinedR ? '—' : v.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 flex items-center gap-2 text-2xs text-ink-secondary">
              <span>−1</span>
              <span className="h-1.5 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(235,104,52,.8), #F8FAFC, rgba(37,99,235,.8))' }} />
              <span>+1</span>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function ProductsTable({ eda, loading, error, reload }) {
  const rows = eda?.product_performance || [];
  const total = rows.reduce((s, r) => s + r.total_revenue, 0) || 1;
  const exportCsv = () =>
    downloadCsv(
      rows,
      [
        { header: 'product_id', key: 'product_id' },
        { header: 'product_name', key: 'product_name' },
        { header: 'category', key: 'category' },
        { header: 'revenue', key: 'total_revenue' },
        { header: 'units', key: 'total_units' },
        { header: 'avg_daily_demand', key: 'avg_daily_demand' },
        { header: 'cv', key: 'cv' },
        { header: 'avg_price', key: 'avg_price' },
      ],
      `product_performance_${eda?.window?.start}_${eda?.window?.end}.csv`
    );
  return (
    <Card>
      <CardHeader title="Product performance" description="Revenue, volume and demand volatility per SKU (CV = std ÷ mean of daily units)" border />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <DataTable
          loading={loading}
          rows={rows}
          rowKey={(r) => r.product_id}
          pageSize={10}
          searchKeys={['product_id', 'product_name', 'category']}
          searchPlaceholder="Search products…"
          initialSort={{ key: 'total_revenue', dir: 'desc' }}
          toolbar={
            <Button size="sm" icon={Download} onClick={exportCsv} disabled={!rows.length}>
              Export
            </Button>
          }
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
            { key: 'total_revenue', header: 'Revenue', align: 'right', render: (r) => <span className="font-medium text-ink">{fmtCurrency(r.total_revenue)}</span> },
            { key: 'share', header: 'Share', align: 'right', sortValue: (r) => r.total_revenue, render: (r) => fmtPct((r.total_revenue / total) * 100) },
            { key: 'total_units', header: 'Units', align: 'right', render: (r) => fmtNumber(r.total_units) },
            { key: 'avg_daily_demand', header: 'Avg / day', align: 'right', render: (r) => fmtNumber(r.avg_daily_demand, 1) },
            {
              key: 'cv',
              header: 'CV',
              align: 'right',
              render: (r) => (
                <span className="inline-flex items-center justify-end gap-2">
                  <span className="hidden h-1.5 w-12 rounded-full bg-subtle 2xl:block">
                    <span className="block h-full rounded-full bg-ink-secondary" style={{ width: `${Math.min(100, r.cv * 100)}%` }} />
                  </span>
                  {fmtNumber(r.cv, 2)}
                </span>
              ),
            },
            { key: 'avg_price', header: 'Avg price', align: 'right', render: (r) => fmtCurrency(r.avg_price, { digits: 2 }) },
          ]}
        />
      )}
    </Card>
  );
}

export default function SalesAnalyticsPage() {
  const { periodDays, periodLabel, revision } = useWorkspace();
  const eda = useApi(() => edaAPI.getInsights(periodDays), [periodDays, revision]);
  const dash = useApi(() => dashboardAPI.getSummary(periodDays), [periodDays, revision]);

  const totals = useMemo(() => {
    const e = eda.data;
    if (!e) return null;
    const rev = e.weekly_demand.reduce((s, w) => s + w.revenue, 0);
    const units = e.weekly_demand.reduce((s, w) => s + w.units_sold, 0);
    return { rev, units, perDay: units / periodDays };
  }, [eda.data, periodDays]);

  const p = dash.data?.period;
  const w = eda.data?.window;
  const loading = eda.loading && !eda.data;

  return (
    <>
      <PageHeader
        title="Sales Analytics"
        description={w ? <span className="num">{periodLabel}: {fmtRange(w.start, w.end)} · all stores</span> : 'Sales volume, revenue mix and demand drivers'}
      />
      {eda.error && !eda.data ? (
        <Card>
          <ErrorState message={eda.error} onRetry={eda.reload} />
        </Card>
      ) : (
        <div className={`space-y-4 transition-opacity duration-150 ${eda.loading && eda.data ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard loading={loading} label="Revenue" value={fmtCurrency(totals?.rev, { compact: true })} delta={<Delta value={p?.change_pct.revenue} />} comparison={p ? `vs ${fmtCurrency(p.previous.revenue, { compact: true })} prior period` : ' '} />
            <KpiCard loading={loading} label="Units sold" value={fmtCompact(totals?.units)} delta={<Delta value={p?.change_pct.units_sold} />} comparison={p ? `vs ${fmtCompact(p.previous.units_sold)} prior period` : ' '} />
            <KpiCard loading={loading} label="Units per day" value={fmtNumber(totals?.perDay)} comparison="All SKUs and stores" />
            <KpiCard
              loading={loading}
              label="Promotion uplift"
              value={eda.data ? fmtSigned(eda.data.promotion_impact.uplift_pct, 1, '%') : '—'}
              comparison={eda.data ? `${fmtNumber(eda.data.promotion_impact.promo_avg, 0)} vs ${fmtNumber(eda.data.promotion_impact.non_promo_avg, 0)} units / store-day` : ' '}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <TrendCard eda={eda.data} loading={loading} error={eda.error} reload={eda.reload} periodDays={periodDays} />
            <CategoryCard eda={eda.data} loading={loading} />
            <DriversCard eda={eda.data} loading={loading} />
            <WeekdayCard eda={eda.data} loading={loading} />
            <DistributionCard eda={eda.data} loading={loading} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8">
              <ProductsTable eda={eda.data} loading={loading} error={eda.error} reload={eda.reload} />
            </div>
            <CorrelationCard eda={eda.data} loading={loading} />
          </div>
        </div>
      )}
    </>
  );
}
