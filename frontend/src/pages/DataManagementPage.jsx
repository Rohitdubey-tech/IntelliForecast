import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Sparkles, Upload, AlertCircle } from 'lucide-react';
import { dataAPI } from '../services/api';

export default function DataManagementPage() {
  const [summary, setSummary] = useState(null);
  const [preview, setPreview] = useState({ columns: [], rows: [], total_rows: 0 });
  const [offset, setOffset] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const [cleanOpts, setCleanOpts] = useState({
    missing_strategy: 'median',
    remove_duplicates: true,
    outlier_strategy: 'iqr_clip',
    fill_missing_dates: true,
  });

  const loadAll = async (newOffset = offset) => {
    const [sumRes, prevRes] = await Promise.all([
      dataAPI.getSummary(),
      dataAPI.getPreview(25, newOffset),
    ]);
    setSummary(sumRes.data);
    setPreview(prevRes.data);
  };

  useEffect(() => {
    loadAll(0).catch(() => {});
  }, []);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await dataAPI.upload(file);
      setMessage(`Uploaded "${res.data.filename}" (${res.data.summary.row_count.toLocaleString()} rows).`);
      await loadAll(0);
      setOffset(0);
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (detail?.errors) {
        setError(detail.errors.join(' | '));
      } else {
        setError(typeof detail === 'string' ? detail : 'Upload failed.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleClean = async () => {
    setCleaning(true);
    setError(null);
    setMessage(null);
    try {
      const res = await dataAPI.clean(cleanOpts);
      const r = res.data.report;
      setMessage(
        `Cleaning complete: ${r.duplicates_removed} duplicates removed, ${r.outliers_capped} outliers capped, ${r.missing_dates_filled} missing dates filled.`
      );
      await loadAll(0);
      setOffset(0);
    } catch (err) {
      setError('Data cleaning failed.');
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload & Sample Bar */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Dataset Ingestion & Schema Validation</h2>
          <p className="text-xs text-slate-400 mt-1">
            Supports CSV/Excel in standardized schema (<code className="text-indigo-300">date, product_id, product_name, category, store_id, units_sold, unit_price, inventory_level, promotional_flag</code>) or Rossmann format.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={dataAPI.sampleUrl}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
          >
            <Download className="w-4 h-4" />
            Download Sample CSV
          </a>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer">
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Upload CSV / Excel'}
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleUpload} className="hidden" />
          </label>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dataset Quality Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Total Rows</p>
            <p className="text-xl font-bold text-white mt-1">{summary.row_count.toLocaleString()}</p>
          </div>
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Date Range</p>
            <p className="text-xs font-semibold text-cyan-300 mt-2">
              {summary.date_range?.start} → {summary.date_range?.end}
            </p>
          </div>
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Missing Values</p>
            <p className="text-xl font-bold text-white mt-1">{summary.total_missing}</p>
          </div>
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Duplicate Records</p>
            <p className="text-xl font-bold text-white mt-1">{summary.duplicate_records}</p>
          </div>
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Outliers (IQR)</p>
            <p className="text-xl font-bold text-amber-400 mt-1">{summary.outlier_count}</p>
          </div>
        </div>
      )}

      {/* Data Cleaning Controls */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 flex-1">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Missing Value Strategy</label>
              <select
                value={cleanOpts.missing_strategy}
                onChange={(e) => setCleanOpts({ ...cleanOpts, missing_strategy: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="median">Median Imputation</option>
                <option value="forward_fill">Forward Fill</option>
                <option value="zero">Zero Fill</option>
                <option value="drop">Drop Rows</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Outlier Handling</label>
              <select
                value={cleanOpts.outlier_strategy}
                onChange={(e) => setCleanOpts({ ...cleanOpts, outlier_strategy: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="iqr_clip">IQR Winsorize (Clip)</option>
                <option value="zscore_clip">Z-Score (3σ Clip)</option>
                <option value="none">Keep All</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 pt-4">
              <input
                type="checkbox"
                checked={cleanOpts.remove_duplicates}
                onChange={(e) => setCleanOpts({ ...cleanOpts, remove_duplicates: e.target.checked })}
                className="rounded border-slate-700 bg-slate-900"
              />
              Remove Duplicates
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300 pt-4">
              <input
                type="checkbox"
                checked={cleanOpts.fill_missing_dates}
                onChange={(e) => setCleanOpts({ ...cleanOpts, fill_missing_dates: e.target.checked })}
                className="rounded border-slate-700 bg-slate-900"
              />
              Fill Missing Dates
            </label>
          </div>
          <button
            onClick={handleClean}
            disabled={cleaning}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {cleaning ? 'Cleaning...' : 'Run Data Cleaning'}
          </button>
        </div>
      </div>

      {/* Dataset Preview Table */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white">Dataset Preview</h3>
          <div className="flex items-center gap-2 text-xs">
            <button
              disabled={offset === 0}
              onClick={() => {
                const next = Math.max(0, offset - 25);
                setOffset(next);
                loadAll(next);
              }}
              className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-slate-400">
              {offset + 1}–{Math.min(offset + 25, preview.total_rows)} of {preview.total_rows.toLocaleString()}
            </span>
            <button
              disabled={offset + 25 >= preview.total_rows}
              onClick={() => {
                const next = offset + 25;
                setOffset(next);
                loadAll(next);
              }}
              className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                {preview.columns.map((col) => (
                  <th key={col} className="py-2 pr-4 font-medium">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {preview.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-900/50">
                  {preview.columns.map((col) => (
                    <td key={col} className="py-2 pr-4 text-slate-300 whitespace-nowrap">
                      {String(row[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
