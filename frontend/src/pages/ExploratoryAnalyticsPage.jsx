import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { edaAPI } from '../services/api';

export default function ExploratoryAnalyticsPage() {
  const [eda, setEda] = useState(null);
  const [granularity, setGranularity] = useState('monthly');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    edaAPI
      .getInsights()
      .then((res) => setEda(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-slate-400 text-sm py-12 text-center">Running automated EDA...</div>;
  if (!eda) return <div className="text-rose-400 text-sm py-12 text-center">Failed to load EDA insights.</div>;

  const demandSeries =
    granularity === 'daily'
      ? eda.daily_demand
      : granularity === 'weekly'
      ? eda.weekly_demand
      : eda.monthly_demand;
  const xKey = granularity === 'daily' ? 'date' : granularity === 'weekly' ? 'week' : 'month';

  return (
    <div className="space-y-6">
      {/* Promo & Holiday Impact Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Promotional Campaign Impact</p>
            <p className="text-2xl font-bold text-emerald-400 mt-1">+{eda.promotion_impact.uplift_pct}% Uplift</p>
            <p className="text-xs text-slate-400 mt-1">
              Promo Avg: {eda.promotion_impact.promo_avg} u/day vs Non-Promo: {eda.promotion_impact.non_promo_avg} u/day
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-semibold">
            Promo Driver
          </span>
        </div>

        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Holiday Effect Analysis</p>
            <p className="text-2xl font-bold text-cyan-400 mt-1">
              {eda.holiday_impact.uplift_pct >= 0 ? '+' : ''}
              {eda.holiday_impact.uplift_pct}% Shift
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Holiday Avg: {eda.holiday_impact.holiday_avg} u/day vs Regular: {eda.holiday_impact.non_holiday_avg} u/day
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-cyan-500/15 text-cyan-300 text-xs font-semibold">
            Calendar Effect
          </span>
        </div>
      </div>

      {/* Granular Demand Trend */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white">Demand Trend Analysis</h3>
          <div className="flex gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            {['daily', 'weekly', 'monthly'].map((g) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className={`px-3 py-1 rounded-lg text-xs font-medium capitalize ${
                  granularity === g ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={demandSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey={xKey} stroke="#64748b" tick={{ fontSize: 11 }} minTickGap={20} />
              <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
              <Line type="monotone" dataKey="units_sold" name="Units Sold" stroke="#6366f1" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Seasonality & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Day-of-Week Seasonality</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.day_of_week_pattern}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                <Bar dataKey="avg_units" name="Avg Units" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Monthly Seasonality</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.monthly_seasonality}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                <Bar dataKey="avg_units" name="Avg Units" fill="#818cf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Sales Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.sales_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="range" stroke="#64748b" tick={{ fontSize: 9 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                <Bar dataKey="count" name="Days" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Product Volatility & Correlation Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 overflow-x-auto">
          <h3 className="text-sm font-semibold text-white mb-4">Product Performance & Demand Volatility</h3>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3 text-right">Avg/Day</th>
                <th className="py-2 pr-3 text-right">Std Dev</th>
                <th className="py-2 text-right">CV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {eda.product_performance.map((p) => (
                <tr key={p.product_id}>
                  <td className="py-2 pr-3 text-white font-medium">{p.product_name}</td>
                  <td className="py-2 pr-3 text-right text-slate-300">{p.avg_daily_demand}</td>
                  <td className="py-2 pr-3 text-right text-slate-300">{p.volatility_std}</td>
                  <td className="py-2 text-right font-mono text-amber-300">{p.cv}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 overflow-x-auto">
          <h3 className="text-sm font-semibold text-white mb-4">Feature Correlation Matrix</h3>
          <table className="w-full text-center text-[11px]">
            <thead>
              <tr className="text-slate-400">
                <th className="py-2 text-left">Feature</th>
                {eda.correlation_matrix.columns.map((c) => (
                  <th key={c} className="py-2 px-1">
                    {c.replace('_', ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {eda.correlation_matrix.columns.map((rowCol, i) => (
                <tr key={rowCol} className="border-t border-slate-800/60">
                  <td className="py-2 text-left font-medium text-slate-300">{rowCol}</td>
                  {eda.correlation_matrix.values[i].map((val, j) => (
                    <td
                      key={j}
                      className={`py-2 px-1 font-mono ${
                        val > 0.3
                          ? 'text-emerald-300 bg-emerald-500/10'
                          : val < -0.3
                          ? 'text-rose-300 bg-rose-500/10'
                          : 'text-slate-400'
                      }`}
                    >
                      {val.toFixed(2)}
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
