import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  DollarSign,
  Package,
  ShoppingCart,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardAPI } from '../services/api';

function KpiCard({ title, value, subtext, icon: Icon, accent = 'indigo' }) {
  const colors = {
    indigo: 'from-indigo-500/20 to-indigo-500/5 text-indigo-400 border-indigo-500/20',
    cyan: 'from-cyan-500/20 to-cyan-500/5 text-cyan-400 border-cyan-500/20',
    emerald: 'from-emerald-500/20 to-emerald-500/5 text-emerald-400 border-emerald-500/20',
    rose: 'from-rose-500/20 to-rose-500/5 text-rose-400 border-rose-500/20',
    amber: 'from-amber-500/20 to-amber-500/5 text-amber-400 border-amber-500/20',
  };

  return (
    <div className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-5 hover:border-slate-700 transition-colors">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400">{title}</p>
          <p className="text-2xl font-bold text-white mt-1.5 tracking-tight">{value}</p>
          {subtext && <p className="text-[11px] text-slate-400 mt-1">{subtext}</p>}
        </div>
        <div className={`p-2.5 rounded-xl bg-gradient-to-br border ${colors[accent]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

export default function ExecutiveDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardAPI
      .getSummary()
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-slate-400 text-sm py-12 text-center">Loading executive analytics...</div>;
  }
  if (!data) {
    return <div className="text-rose-400 text-sm py-12 text-center">Failed to load dashboard summary.</div>;
  }

  const { kpis, revenue_trend, historical_vs_predicted, top_products, category_demand, inventory_health } = data;

  return (
    <div className="space-y-6">
      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Revenue"
          value={`$${(kpis.total_revenue / 1e6).toFixed(2)}M`}
          subtext={`$${kpis.total_revenue.toLocaleString()} cumulative`}
          icon={DollarSign}
          accent="emerald"
        />
        <KpiCard
          title="Total Products"
          value={kpis.total_products}
          subtext="Active retail SKUs"
          icon={Package}
          accent="indigo"
        />
        <KpiCard
          title="Total Orders / Units"
          value={kpis.total_orders.toLocaleString()}
          subtext="Historical units sold"
          icon={ShoppingCart}
          accent="cyan"
        />
        <KpiCard
          title="Avg Daily Demand"
          value={`${kpis.avg_daily_demand.toLocaleString()} u/day`}
          subtext="Across all stores"
          icon={TrendingUp}
          accent="indigo"
        />
        <KpiCard
          title="30-Day Forecasted Demand"
          value={kpis.forecasted_demand_30d.toLocaleString()}
          subtext="Next 30 days ML projection"
          icon={TrendingUp}
          accent="cyan"
        />
        <KpiCard
          title="Inventory Value"
          value={`$${kpis.inventory_value.toLocaleString()}`}
          subtext="Current on-hand valuation"
          icon={Warehouse}
          accent="emerald"
        />
        <KpiCard
          title="Stockout Risk"
          value={`${kpis.stockout_risk_pct}%`}
          subtext={`${kpis.high_stockout_skus} SKUs high risk`}
          icon={AlertTriangle}
          accent="rose"
        />
        <KpiCard
          title="Overstock Risk"
          value={`${kpis.overstock_risk_pct}%`}
          subtext={`${kpis.high_overstock_skus} SKUs excess stock`}
          icon={Boxes}
          accent="amber"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Monthly Revenue & Sales Trend</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenue_trend}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#6366f1" fill="url(#revGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Historical vs Predicted Demand (30d)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historical_vs_predicted}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={20} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="historical"
                  name="Historical Units"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="predicted"
                  name="Predicted Demand"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#0b1120] border border-slate-800/90 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Category-Wise Demand</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={category_demand} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="category" stroke="#94a3b8" tick={{ fontSize: 11 }} width={110} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }}
                />
                <Bar dataKey="units_sold" name="Units Sold" fill="#22d3ee" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#0b1120] border border-slate-800/90 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white">Top-Performing Products & Inventory Health</h3>
            <div className="flex gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300">
                Optimal: {inventory_health.optimal}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300">
                Stockout Risk: {inventory_health.stockout_risk}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300">
                Overstock: {inventory_health.overstock_risk}
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-4">SKU</th>
                  <th className="py-2.5 pr-4">Product Name</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4 text-right">Units Sold</th>
                  <th className="py-2.5 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {top_products.map((p) => (
                  <tr key={p.product_id} className="hover:bg-slate-900/50">
                    <td className="py-2.5 pr-4 font-mono text-indigo-300">{p.product_id}</td>
                    <td className="py-2.5 pr-4 text-white font-medium">{p.product_name}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{p.category}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-200">{p.units_sold.toLocaleString()}</td>
                    <td className="py-2.5 text-right font-semibold text-emerald-400">
                      ${p.revenue.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
