import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { forecastAPI, modelsAPI, reportsAPI } from '../services/api';
import { errorMessage, useApi } from '../lib/useApi';
import { downloadFromApi } from '../lib/download';
import { useWorkspace } from '../context/WorkspaceContext';
import { fmtDate, fmtDateTime, fmtNumber, fmtVersion } from '../lib/format';
import { Badge, Button, Card, CardHeader, DataTable, EmptyState, ErrorState, PageHeader, Select, useToast } from '../components/ui';

function ReportRow({ icon: Icon, title, description, format, contents, controls, onDownload, loading }) {
  return (
    <li className="row-hover group flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-6">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-ink-secondary transition-colors duration-150 group-hover:border-accent-line group-hover:bg-accent-soft group-hover:text-accent">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-ink">{title}</p>
            <Badge>{format}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
          <p className="mt-1 text-2xs text-ink-muted">{contents}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-end gap-2 pl-11 md:pl-0">
        {controls}
        <Button icon={Download} onClick={onDownload} loading={loading}>
          Download
        </Button>
      </div>
    </li>
  );
}

export default function ReportsPage() {
  const { filters, dataset, productName, revision } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);
  const [fc, setFc] = useState({ product_id: 'ALL', horizon_days: 30 });
  const history = useApi(() => forecastAPI.history(), [revision]);
  const perf = useApi(() => modelsAPI.performance(), [revision]);

  const download = async (key, path, name) => {
    setBusy(key);
    try {
      await downloadFromApi(path, name);
      toast({ title: 'Download started', description: name });
    } catch (err) {
      toast({ tone: 'error', title: 'Export failed', description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const asOf = dataset?.date_range?.end ? `Data through ${fmtDate(dataset.date_range.end)}` : '';
  const model = perf.data?.trained ? `${perf.data.best_model_name} v${fmtVersion(perf.data.version)}` : 'no trained model';

  return (
    <>
      <PageHeader title="Reports" description="Export planning outputs for stakeholders and downstream systems." />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Exports" description={`${asOf}${asOf ? ' · ' : ''}forecasts from ${model}`} border />
          <ul className="divide-y divide-line">
            <ReportRow
              icon={FileText}
              title="Executive summary"
              format="PDF"
              description="Headline KPIs, model benchmark results, SKU stock positions and open alerts."
              contents="Revenue · orders · 30-day forecast · inventory value · MAE / RMSE / MAPE / WAPE / R² · reorder recommendations"
              loading={busy === 'pdf'}
              onDownload={() => download('pdf', reportsAPI.exportPath('pdf'), 'intelliforecast_executive_report.pdf')}
            />
            <ReportRow
              icon={FileSpreadsheet}
              title="Inventory policy"
              format="CSV"
              description="One row per SKU with safety stock, reorder point, EOQ, days of cover and risk flags."
              contents="Default policy: 7-day lead time, 95% service level. Use Inventory Analytics to export other policies."
              loading={busy === 'inv'}
              onDownload={() => download('inv', reportsAPI.exportPath('csv'), 'intelliforecast_inventory_report.csv')}
            />
            <ReportRow
              icon={FileSpreadsheet}
              title="Demand forecast"
              format="CSV"
              description="Daily point forecast with 95% lower and upper bounds from the production model."
              contents="Columns: date, predicted_units, lower_bound, upper_bound, uncertainty_pct"
              loading={busy === 'fc'}
              controls={
                <>
                  <Select
                    fieldClassName="w-full sm:w-56"
                    aria-label="Product"
                    value={fc.product_id}
                    onChange={(e) => setFc({ ...fc, product_id: e.target.value })}
                    options={[{ value: 'ALL', label: 'All products' }, ...filters.products.map((p) => ({ value: p.product_id, label: `${p.product_name}` }))]}
                  />
                  <Select
                    fieldClassName="w-28"
                    aria-label="Horizon"
                    value={fc.horizon_days}
                    onChange={(e) => setFc({ ...fc, horizon_days: Number(e.target.value) })}
                    options={[7, 14, 30, 60, 90].map((d) => ({ value: d, label: `${d} days` }))}
                  />
                </>
              }
              onDownload={() => download('fc', forecastAPI.exportPath(fc), `forecast_${fc.product_id}_${fc.horizon_days}d.csv`)}
            />
          </ul>
        </Card>

        <Card>
          <CardHeader title="Forecast log" description="Every forecast generated in this workspace (latest 25), with the model version used" border />
          {history.error ? (
            <ErrorState message={history.error} onRetry={history.reload} />
          ) : (
            <DataTable
              loading={history.loading && !history.data}
              rows={history.data?.history || []}
              rowKey={(r) => r.id}
              pageSize={10}
              searchKeys={['product_id', 'store_id', 'category', 'model_used', (r) => productName(r.product_id)]}
              searchPlaceholder="Search the log…"
              initialSort={{ key: 'created_at', dir: 'desc' }}
              empty={<EmptyState title="No forecasts yet" description="Forecasts generated on the Demand Forecasting page appear here." />}
              columns={[
                { key: 'created_at', header: 'Generated', render: (r) => <span className="text-ink-secondary num">{fmtDateTime(r.created_at)}</span> },
                { key: 'product_id', header: 'Product', render: (r) => (r.product_id === 'ALL' ? 'All products' : productName(r.product_id)) },
                { key: 'store_id', header: 'Store', render: (r) => <span className="text-ink-secondary">{r.store_id === 'ALL' ? 'All' : r.store_id}</span> },
                { key: 'category', header: 'Category', render: (r) => <span className="text-ink-secondary">{r.category === 'ALL' ? 'All' : r.category}</span> },
                { key: 'horizon_days', header: 'Horizon', align: 'right', render: (r) => `${r.horizon_days}d` },
                { key: 'total_predicted_demand', header: 'Total forecast', align: 'right', render: (r) => <span className="font-medium text-ink">{fmtNumber(r.total_predicted_demand)}</span> },
                { key: 'model_used', header: 'Model', render: (r) => <span className="text-ink-secondary">{r.model_used}</span> },
                { key: 'model_version', header: 'Version', render: (r) => <span className="text-ink-secondary num">{fmtVersion(r.model_version)}</span> },
              ]}
            />
          )}
        </Card>
      </div>
    </>
  );
}
