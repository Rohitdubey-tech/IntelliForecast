import React, { useEffect, useState } from 'react';
import { Download, TrendingUp } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dataAPI, forecastAPI } from '../services/api';

export default function DemandForecastingPage() {
  const [filters, setFilters] = useState({ products: [], stores: [], categories: [] });
  const [form, setForm] = useState({
    product_id: 'ALL',
    store_id: 'ALL',
    category: 'ALL',
    horizon_days: 30,
    promo_future: 0,
  });
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState('daily');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runForecast = async (params = form) => {
    setLoading(true);
    setError('');
    try {
      const [fcRes, histRes] = await Promise.all([
        forecastAPI.generate(params),
        forecastAPI.history(),
      ]);
      setResult(fcRes.data);
      setHistory(histRes.data.history || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Forecast generation failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    dataAPI
      .getSummary()
      .then((res) => setFilters(res.data.filters || { products: [], stores: [], categories: [] }))
      .catch(() => {});
    runForecast(form);
  }, []);

  const chartData = result
    ? [
        ...result.historical.map((h) => ({
          date: h.date,
          actual: h.actual_units,
          predicted: null,
          range: null,
        })),
        ...result.daily_forecast.map((f) => ({
          date: f.date,
          actual: null,
          predicted: f.predicted_units,
          range: [f.lower_bound, f.upper_bound],
        })),
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Product</label>
            <select
              value={form.product_id}
              onChange={(e) => setForm({ ...form, product_id: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All Products</option>
              {filters.products.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  {p.product_id} - {p.product_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Store</label>
            <select
              value={form.store_id}
              onChange={(e) => setForm({ ...form, store_id: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All Stores</option>
              {filters.stores.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All Categories</option>
              {filters.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Horizon</label>
            <select
              value={form.horizon_days}
              onChange={(e) => setForm({ ...form, horizon_days: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {[7, 14, 30, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} Days
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 pb-2">
            <input
              type="checkbox"
              checked={form.promo_future === 1}
              onChange={(e) => setForm({ ...form, promo_future: e.target.checked ? 1 : 0 })}
              className="rounded border-slate-700 bg-slate-900"
            />
            Promo Planned
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => runForecast(form)}
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
            >
              <TrendingUp className="w-4 h-4" />
              {loading ? 'Running...' : 'Forecast'}
            </button>
            <a
              href={forecastAPI.exportUrl(form)}
              title="Download Forecast CSV"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            >
              <Download className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">{error}</div>
      )}

      {result && (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Total Predicted Demand</p>
              <p className="text-2xl font-bold text-white mt-1">
                {result.summary.total_predicted_demand.toLocaleString()}
              </p>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Avg Daily Forecast</p>
              <p className="text-2xl font-bold text-cyan-400 mt-1">
                {result.summary.avg_daily_forecast.toLocaleString()} u/day
              </p>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Forecast Uncertainty (±95% CI)</p>
              <p className="text-2xl font-bold text-amber-400 mt-1">±{result.summary.avg_uncertainty_pct}%</p>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Active Model</p>
              <p className="text-sm font-semibold text-emerald-400 mt-2">{result.model_used}</p>
              <p className="text-[11px] text-slate-500 font-mono">v{result.model_version}</p>
            </div>
          </div>

          {/* Chart */}
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">
              Historical Demand & {form.horizon_days}-Day Forecast with 95% Confidence Interval
            </h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={20} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="range"
                    name="95% Confidence Band"
                    fill="#10b981"
                    fillOpacity={0.15}
                    stroke="none"
                  />
                  <Line type="monotone" dataKey="actual" name="Historical" stroke="#38bdf8" strokeWidth={2} dot={false} />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    name="Forecast"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Daily / Weekly / Monthly Tables */}
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Forecast Breakdown</h3>
              <div className="flex gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
                {['daily', 'weekly', 'monthly'].map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`px-3 py-1 rounded-lg text-xs capitalize ${
                      tab === t ? 'bg-indigo-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-4">Period</th>
                    <th className="py-2 pr-4 text-right">Predicted Units</th>
                    <th className="py-2 pr-4 text-right">Lower 95%</th>
                    <th className="py-2 text-right">Upper 95%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {(tab === 'daily'
                    ? result.daily_forecast
                    : tab === 'weekly'
                    ? result.weekly_forecast
                    : result.monthly_forecast
                  ).map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-4 font-mono text-slate-300">{r.date || r.week || r.month}</td>
                      <td className="py-2 pr-4 text-right font-semibold text-emerald-400">
                        {r.predicted_units.toLocaleString()}
                      </td>
                      <td className="py-2 pr-4 text-right text-slate-400">{r.lower_bound.toLocaleString()}</td>
                      <td className="py-2 text-right text-slate-400">{r.upper_bound.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Forecast History */}
          {history.length > 0 && (
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <h3 className="text-sm font-semibold text-white mb-3">Recent Forecast Runs</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-4">Product</th>
                    <th className="py-2 pr-4">Store</th>
                    <th className="py-2 pr-4">Horizon</th>
                    <th className="py-2 pr-4 text-right">Total Predicted</th>
                    <th className="py-2">Model</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {history.slice(0, 6).map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 pr-4 text-indigo-300">{h.product_id}</td>
                      <td className="py-2 pr-4 text-slate-300">{h.store_id}</td>
                      <td className="py-2 pr-4 text-slate-300">{h.horizon_days}d</td>
                      <td className="py-2 pr-4 text-right font-semibold text-white">
                        {h.total_predicted_demand.toLocaleString()}
                      </td>
                      <td className="py-2 text-slate-400">{h.model_used}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
