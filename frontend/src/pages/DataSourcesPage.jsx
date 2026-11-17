import React, { useEffect, useRef, useState } from 'react';
import { Download, FileUp, Sparkles } from 'lucide-react';
import { dataAPI } from '../services/api';
import { errorMessage } from '../lib/useApi';
import { downloadFromApi } from '../lib/download';
import { useWorkspace } from '../context/WorkspaceContext';
import { fmtDate, fmtNumber } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  ErrorState,
  InlineAlert,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  TableSkeleton,
  useToast,
} from '../components/ui';

const PAGE = 25;
const REQUIRED = ['date', 'product_id', 'product_name', 'category', 'store_id', 'units_sold', 'unit_price', 'inventory_level', 'promotional_flag'];

function QualityStrip({ s }) {
  const items = [
    ['Rows', fmtNumber(s.row_count), `${s.column_count} columns`],
    ['Date range', fmtDate(s.date_range?.start), `to ${fmtDate(s.date_range?.end)}`],
    ['Coverage', `${s.unique_products} SKUs`, `${s.unique_stores} stores · ${s.unique_categories} categories`],
    ['Missing values', fmtNumber(s.total_missing), s.total_missing ? 'cells need imputation' : 'No gaps'],
    ['Duplicates', fmtNumber(s.duplicate_records), 'by date · SKU · store'],
    ['Outliers (IQR)', fmtNumber(s.outlier_count), `${((s.outlier_count / Math.max(1, s.row_count)) * 100).toFixed(1)}% of units_sold`],
  ];
  return (
    <Card className="grid grid-cols-2 divide-line sm:grid-cols-3 xl:grid-cols-6 xl:divide-x">
      {items.map(([label, value, sub]) => (
        <div key={label} className="stat-cell min-w-0 px-4 py-3">
          <p className="truncate text-xs text-ink-secondary">{label}</p>
          <p className="mt-0.5 truncate text-lg font-semibold text-ink num">{value}</p>
          <p className="truncate text-xs text-ink-secondary">{sub}</p>
        </div>
      ))}
    </Card>
  );
}

function ColumnProfile({ s }) {
  const stats = s.numeric_stats || {};
  return (
    <Card>
      <CardHeader title="Column profile" description="Summary statistics for numeric fields" border />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-canvas text-2xs uppercase tracking-[0.04em] text-ink-secondary">
              {['Column', 'Missing', 'Mean', 'Std', 'Min', 'Median', 'Max'].map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-2 font-medium first:pl-4 last:pr-4 ${i ? 'text-right' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(stats).map(([col, v]) => (
              <tr key={col} className="border-b border-line-soft last:border-0">
                <td className="px-4 py-2 font-mono text-xs text-ink">{col}</td>
                {[s.missing_values?.[col] ?? 0, v.mean, v.std, v.min, v.median, v.max].map((x, i) => (
                  <td key={i} className="px-3 py-2 text-right text-ink-secondary num last:pr-4">
                    {fmtNumber(x, i === 0 ? 0 : 2)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function DataSourcesPage() {
  const { dataset, datasetLoading, datasetError, invalidate } = useWorkspace();
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(null);
  const [uploadErrors, setUploadErrors] = useState(null);
  const [cleanOpts, setCleanOpts] = useState({ missing_strategy: 'median', remove_duplicates: true, outlier_strategy: 'iqr_clip', fill_missing_dates: true });
  const [confirmClean, setConfirmClean] = useState(false);
  const [offset, setOffset] = useState(0);
  const [preview, setPreview] = useState({ data: null, loading: true, error: null });

  const loadPreview = async (o = offset) => {
    setPreview((p) => ({ ...p, loading: true, error: null }));
    try {
      const res = await dataAPI.getPreview(PAGE, o);
      setPreview({ data: res.data, loading: false, error: null });
    } catch (err) {
      setPreview((p) => ({ ...p, loading: false, error: errorMessage(err) }));
    }
  };
  useEffect(() => {
    loadPreview(offset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset, dataset]);

  const doUpload = async () => {
    const file = pending;
    setBusy('upload');
    setUploadErrors(null);
    try {
      const res = await dataAPI.upload(file);
      toast({ title: 'Dataset activated', description: `${res.data.filename} · ${fmtNumber(res.data.summary.row_count)} rows` });
      setOffset(0);
      invalidate();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setUploadErrors(detail?.errors || [errorMessage(err, 'Upload failed.')]);
      toast({ tone: 'error', title: 'Upload rejected', description: file.name });
    } finally {
      setBusy(null);
      setPending(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const doClean = async () => {
    setBusy('clean');
    try {
      const res = await dataAPI.clean(cleanOpts);
      const r = res.data.report;
      toast({ title: 'Dataset cleaned', description: `${r.duplicates_removed} duplicates removed · ${r.outliers_capped} outliers capped · ${r.missing_dates_filled} dates filled` });
      setConfirmClean(false);
      setOffset(0);
      invalidate();
    } catch (err) {
      toast({ tone: 'error', title: 'Cleaning failed', description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const downloadSample = async () => {
    setBusy('sample');
    try {
      await downloadFromApi(dataAPI.samplePath, 'intelliforecast_sample_retail_sales.csv');
    } catch (err) {
      toast({ tone: 'error', title: 'Download failed', description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const pv = preview.data;

  return (
    <>
      <PageHeader
        title="Data Sources"
        description="The active dataset feeds every forecast, analysis and inventory calculation."
        actions={
          <>
            <Button icon={Download} onClick={downloadSample} loading={busy === 'sample'}>
              Sample CSV
            </Button>
            <Button variant="primary" icon={FileUp} onClick={() => fileRef.current?.click()} loading={busy === 'upload'}>
              Upload dataset
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPending(f);
              }}
            />
          </>
        }
      />

      <ConfirmDialog
        open={!!pending}
        onClose={() => {
          setPending(null);
          if (fileRef.current) fileRef.current.value = '';
        }}
        onConfirm={doUpload}
        loading={busy === 'upload'}
        title="Replace the active dataset?"
        description={pending ? `“${pending.name}” (${(pending.size / 1024).toFixed(0)} KB) will be validated and, if it passes, replace the current dataset for all users of this workspace.` : ''}
        confirmLabel="Validate and activate"
      >
        <p className="text-xs text-ink-secondary">
          Required columns: <span className="font-mono text-ink">{REQUIRED.join(', ')}</span>. Rossmann-format files are converted automatically. Retrain models afterwards so forecasts reflect the new data.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmClean}
        onClose={() => setConfirmClean(false)}
        onConfirm={doClean}
        loading={busy === 'clean'}
        title="Clean the active dataset?"
        description="Cleaning rewrites the active dataset in place. Re-upload the original file if you need to undo it."
        confirmLabel="Run cleaning"
      />

      <div className="space-y-4">
        {uploadErrors && (
          <InlineAlert tone="danger" title="Schema validation failed" action={<Button size="sm" variant="ghost" onClick={() => setUploadErrors(null)}>Dismiss</Button>}>
            <ul className="list-disc pl-4">
              {uploadErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </InlineAlert>
        )}

        {datasetError && !dataset ? (
          <Card>
            <ErrorState message={errorMessage(datasetError)} onRetry={invalidate} />
          </Card>
        ) : datasetLoading && !dataset ? (
          <Skeleton className="h-[74px] rounded-lg" />
        ) : (
          dataset && <QualityStrip s={dataset} />
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Card className="xl:col-span-5">
            <CardHeader title="Data cleaning" description="Impute gaps, remove duplicates and cap outliers in units sold" border />
            <form
              className="space-y-4 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmClean(true);
              }}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Missing values"
                  value={cleanOpts.missing_strategy}
                  onChange={(e) => setCleanOpts({ ...cleanOpts, missing_strategy: e.target.value })}
                  options={[
                    { value: 'median', label: 'Median imputation' },
                    { value: 'forward_fill', label: 'Forward fill' },
                    { value: 'zero', label: 'Fill with zero' },
                    { value: 'drop', label: 'Drop rows' },
                  ]}
                />
                <Select
                  label="Outliers"
                  value={cleanOpts.outlier_strategy}
                  onChange={(e) => setCleanOpts({ ...cleanOpts, outlier_strategy: e.target.value })}
                  options={[
                    { value: 'iqr_clip', label: 'Clip to IQR fences' },
                    { value: 'zscore_clip', label: 'Clip at ±3σ' },
                    { value: 'none', label: 'Keep all values' },
                  ]}
                />
              </div>
              <Checkbox label="Remove duplicate records" checked={cleanOpts.remove_duplicates} onChange={(v) => setCleanOpts({ ...cleanOpts, remove_duplicates: v })} />
              <Checkbox label="Fill missing calendar dates" description="Adds zero-sales rows for dates absent from a SKU-store series" checked={cleanOpts.fill_missing_dates} onChange={(v) => setCleanOpts({ ...cleanOpts, fill_missing_dates: v })} />
              <div className="border-t border-line pt-4">
                <Button type="submit" icon={Sparkles} loading={busy === 'clean'}>
                  Run cleaning
                </Button>
              </div>
            </form>
          </Card>
          <div className="xl:col-span-7">{dataset ? <ColumnProfile s={dataset} /> : <Skeleton className="h-64 rounded-lg" />}</div>
        </div>

        <Card>
          <CardHeader
            title="Records"
            description="Raw rows of the active dataset"
            border
            actions={pv && <Badge>{fmtNumber(pv.total_rows)} rows</Badge>}
          />
          {preview.error ? (
            <ErrorState message={preview.error} onRetry={() => loadPreview(offset)} />
          ) : !pv ? (
            <TableSkeleton rows={8} cols={8} />
          ) : (
            <>
              <div className={`max-h-[520px] overflow-auto transition-opacity ${preview.loading ? 'opacity-60' : ''}`}>
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-[1]">
                    <tr className="border-b border-line bg-canvas">
                      {pv.columns.map((c) => (
                        <th key={c} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-mono text-2xs font-medium text-ink-secondary first:pl-4">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pv.rows.map((r, i) => (
                      <tr key={offset + i} className="row-hover border-b border-line-soft">
                        {pv.columns.map((c) => (
                          <td key={c} className={`whitespace-nowrap px-3 py-1.5 text-xs first:pl-4 ${typeof r[c] === 'number' ? 'text-right text-ink num' : 'text-ink-secondary'}`}>
                            {String(r[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={offset / PAGE} pages={Math.max(1, Math.ceil(pv.total_rows / PAGE))} total={pv.total_rows} pageSize={PAGE} onPage={(p) => setOffset(p * PAGE)} />
            </>
          )}
        </Card>
      </div>
    </>
  );
}
