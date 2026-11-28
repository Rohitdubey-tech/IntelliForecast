import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { inventoryAPI } from '../services/api';

export default function InventoryOptimizationPage() {
  const [params, setParams] = useState({
    lead_time_days: 7,
    ordering_cost: 50,
    holding_cost_per_unit: 2.5,
    service_level: 0.95,
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const runOptimize = async (p = params) => {
    setLoading(true);
    try {
      const res = await inventoryAPI.optimize(p);
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runOptimize(params);
  }, []);

  const badgeClass = (risk) =>
    risk === 'HIGH'
      ? 'bg-rose-500/20 text-rose-300'
      : risk === 'MEDIUM'
      ? 'bg-amber-500/20 text-amber-300'
      : 'bg-emerald-500/20 text-emerald-300';

  return (
    <div className="space-y-6">
      {/* Configurable Assumptions */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Supplier Lead Time (Days)</label>
            <input
              type="number"
              min={1}
              max={90}
              value={params.lead_time_days}
              onChange={(e) => setParams({ ...params, lead_time_days: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Ordering Cost ($/order)</label>
            <input
              type="number"
              min={1}
              value={params.ordering_cost}
              onChange={(e) => setParams({ ...params, ordering_cost: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Holding Cost ($/unit/yr)</label>
            <input
              type="number"
              step="0.5"
              min={0.1}
              value={params.holding_cost_per_unit}
              onChange={(e) => setParams({ ...params, holding_cost_per_unit: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Target Service Level</label>
            <select
              value={params.service_level}
              onChange={(e) => setParams({ ...params, service_level: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value={0.9}>90% (Z=1.28)</option>
              <option value={0.95}>95% (Z=1.65)</option>
              <option value={0.98}>98% (Z=2.05)</option>
              <option value={0.99}>99% (Z=2.33)</option>
            </select>
          </div>
          <button
            onClick={() => runOptimize(params)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
          >
            <RefreshCw className="w-4 h-4" />
            {loading ? 'Calculating...' : 'Recalculate EOQ & ROP'}
          </button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Total Inventory Value</p>
              <p className="text-xl font-bold text-white mt-1">${data.summary.total_inventory_value.toLocaleString()}</p>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">High Stockout Risk SKUs</p>
              <p className="text-xl font-bold text-rose-400 mt-1">{data.summary.high_stockout_count}</p>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Overstock SKUs</p>
              <p className="text-xl font-bold text-amber-400 mt-1">{data.summary.high_overstock_count}</p>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Optimal Stock SKUs</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">{data.summary.optimal_count}</p>
            </div>
          </div>

          {/* SKU Table */}
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 overflow-x-auto">
            <h3 className="text-sm font-semibold text-white mb-4">SKU-Level Inventory Optimization Engine</h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3">SKU</th>
                  <th className="py-2.5 pr-3">Product</th>
                  <th className="py-2.5 pr-3 text-right">On Hand</th>
                  <th className="py-2.5 pr-3 text-right">Avg/Day</th>
                  <th className="py-2.5 pr-3 text-right">Safety Stock</th>
                  <th className="py-2.5 pr-3 text-right">Reorder Pt</th>
                  <th className="py-2.5 pr-3 text-right">EOQ</th>
                  <th className="py-2.5 pr-3 text-right">Days Left</th>
                  <th className="py-2.5 pr-3">Stockout</th>
                  <th className="py-2.5 pr-3">Overstock</th>
                  <th className="py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.items.map((item) => (
                  <tr key={item.product_id} className="hover:bg-slate-900/50">
                    <td className="py-2.5 pr-3 font-mono text-indigo-300">{item.product_id}</td>
                    <td className="py-2.5 pr-3 text-white font-medium">{item.product_name}</td>
                    <td className="py-2.5 pr-3 text-right text-slate-200">{item.current_inventory.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-slate-300">{item.avg_daily_demand}</td>
                    <td className="py-2.5 pr-3 text-right text-slate-300">{item.safety_stock.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-cyan-300">
                      {item.reorder_point.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-slate-300">{item.eoq.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right font-mono text-white">{item.days_of_inventory}d</td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badgeClass(item.stockout_risk)}`}>
                        {item.stockout_risk}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badgeClass(item.overstock_risk)}`}>
                        {item.overstock_risk}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-indigo-300">{item.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Alerts */}
          {data.alerts.length > 0 && (
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Active Reorder & Overstock Alerts
              </h3>
              {data.alerts.map((al) => (
                <div key={al.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300">
                  <span className="font-semibold text-white mr-2">[{al.severity}]</span>
                  {al.message}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
