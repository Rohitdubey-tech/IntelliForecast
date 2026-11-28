import React, { useEffect, useState } from 'react';
import { FlaskConical, Play } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dataAPI, scenarioAPI } from '../services/api';

export default function ScenarioAnalysisPage() {
  const [products, setProducts] = useState([]);
  const [params, setParams] = useState({
    product_id: 'ALL',
    demand_change_pct: 20,
    price_change_pct: 0,
    promo_active: false,
    supplier_delay_days: 0,
    seasonal_multiplier: 1.0,
    horizon_days: 30,
  });
  const [sim, setSim] = useState(null);
  const [loading, setLoading] = useState(false);

  const runSim = async (p = params) => {
    setLoading(true);
    try {
      const res = await scenarioAPI.simulate(p);
      setSim(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    dataAPI
      .getSummary()
      .then((res) => setProducts(res.data.filters?.products || []))
      .catch(() => {});
    runSim(params);
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">What-If Supply Chain & Demand Simulator</h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-300">
            SIMULATED SCENARIO ENGINE
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Product</label>
            <select
              value={params.product_id}
              onChange={(e) => setParams({ ...params, product_id: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All Products</option>
              {products.map((p) => (
                <option key={p.product_id} value={p.product_id}>
                  {p.product_id}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Demand Shock: {params.demand_change_pct > 0 ? `+${params.demand_change_pct}%` : `${params.demand_change_pct}%`}
            </label>
            <select
              value={params.demand_change_pct}
              onChange={(e) => setParams({ ...params, demand_change_pct: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {[-30, -20, -10, 0, 10, 20, 30].map((v) => (
                <option key={v} value={v}>
                  {v > 0 ? `+${v}%` : `${v}%`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Price Change (%)</label>
            <input
              type="number"
              min={-50}
              max={50}
              value={params.price_change_pct}
              onChange={(e) => setParams({ ...params, price_change_pct: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Supplier Delay (Days)</label>
            <input
              type="number"
              min={0}
              max={45}
              value={params.supplier_delay_days}
              onChange={(e) => setParams({ ...params, supplier_delay_days: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 pb-2">
            <input
              type="checkbox"
              checked={params.promo_active}
              onChange={(e) => setParams({ ...params, promo_active: e.target.checked })}
              className="rounded border-slate-700 bg-slate-900"
            />
            Promo Campaign
          </label>
          <button
            onClick={() => runSim(params)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white"
          >
            <Play className="w-4 h-4" />
            {loading ? 'Simulating...' : 'Run Simulation'}
          </button>
        </div>
      </div>

      {sim && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
              <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[10px] font-semibold">
                BASELINE MODEL PROJECTION
              </span>
              <div className="grid grid-cols-2 gap-4 mt-4 text-xs">
                <div>
                  <p className="text-slate-400">Projected Revenue</p>
                  <p className="text-lg font-bold text-white">${sim.baseline.projected_revenue.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-slate-400">Total Demand</p>
                  <p className="text-lg font-bold text-white">{sim.baseline.total_demand.toLocaleString()} u</p>
                </div>
                <div>
                  <p className="text-slate-400">Stockout Probability</p>
                  <p className="text-lg font-bold text-cyan-300">{sim.baseline.stockout_probability_pct}%</p>
                </div>
                <div>
                  <p className="text-slate-400">Potential Lost Sales</p>
                  <p className="text-lg font-bold text-slate-300">${sim.baseline.potential_lost_sales.toLocaleString()}</p>
                </div>
              </div>
            </div>

            <div className="bg-[#0b1120] border border-amber-500/40 rounded-2xl p-5">
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                SIMULATED WHAT-IF OUTCOME
              </span>
              <div className="grid grid-cols-2 gap-4 mt-4 text-xs">
                <div>
                  <p className="text-slate-400">Projected Revenue</p>
                  <p className="text-lg font-bold text-amber-300">${sim.simulated.projected_revenue.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-slate-400">Total Demand</p>
                  <p className="text-lg font-bold text-white">{sim.simulated.total_demand.toLocaleString()} u</p>
                </div>
                <div>
                  <p className="text-slate-400">Stockout Probability</p>
                  <p className="text-lg font-bold text-rose-400">{sim.simulated.stockout_probability_pct}%</p>
                </div>
                <div>
                  <p className="text-slate-400">Recommended Reorder</p>
                  <p className="text-lg font-bold text-emerald-400">
                    {sim.simulated.recommended_reorder_qty.toLocaleString()} u
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Baseline vs Simulated Daily Demand</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sim.daily_comparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="day" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="baseline_demand" name="Baseline" stroke="#38bdf8" strokeWidth={2} />
                  <Line
                    type="monotone"
                    dataKey="simulated_demand"
                    name="Simulated Scenario"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    strokeDasharray="5 5"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
