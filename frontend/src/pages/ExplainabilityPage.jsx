import React, { useEffect, useState } from 'react';
import { BrainCircuit } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dataAPI, explainabilityAPI } from '../services/api';

export default function ExplainabilityPage() {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('ALL');
  const [xai, setXai] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadXai = async (prodId) => {
    setLoading(true);
    try {
      const res = await explainabilityAPI.getForProduct(prodId);
      setXai(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    dataAPI
      .getSummary()
      .then((res) => setProducts(res.data.filters?.products || []))
      .catch(() => {});
    loadXai('ALL');
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">SHAP Explainable AI (Global & Product-Level)</h2>
          <p className="text-xs text-slate-400 mt-1">
            Inspect feature attribution, promotional uplift drivers, and historical lag contributions.
          </p>
        </div>
        <select
          value={selectedProduct}
          onChange={(e) => {
            setSelectedProduct(e.target.value);
            loadXai(e.target.value);
          }}
          className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Products (Global Sample)</option>
          {products.map((p) => (
            <option key={p.product_id} value={p.product_id}>
              {p.product_id} - {p.product_name}
            </option>
          ))}
        </select>
      </div>

      {loading && <div className="text-slate-400 text-sm py-12 text-center">Computing SHAP values...</div>}

      {!loading && xai && (
        <>
          <div className="bg-gradient-to-r from-indigo-950/70 to-slate-900 border border-indigo-500/30 rounded-2xl p-5 flex items-start gap-4">
            <div className="p-3 rounded-xl bg-indigo-500/20 text-indigo-300 shrink-0">
              <BrainCircuit className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-indigo-300 uppercase tracking-wider">
                Human-Readable AI Explanation ({xai.model_used})
              </p>
              <p className="text-sm text-white mt-1.5 leading-relaxed">{xai.narrative}</p>
              <div className="flex flex-wrap gap-4 mt-3 text-xs text-slate-300">
                <span>
                  Historical Pattern Impact:{' '}
                  <strong className="text-cyan-300">{xai.historical_pattern_impact_units} units</strong>
                </span>
                <span>
                  Promotional Impact:{' '}
                  <strong className="text-emerald-300">{xai.promo_impact_units} units</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Global Feature Importance (Mean |SHAP|)</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={xai.global_importance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" stroke="#94a3b8" tick={{ fontSize: 10 }} width={150} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                    <Bar dataKey="importance" name="Mean |SHAP|" fill="#6366f1" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-white mb-4">
                Product-Level Prediction Drivers ({xai.product_id})
              </h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={xai.local_contributions} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" stroke="#94a3b8" tick={{ fontSize: 10 }} width={150} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                    <Bar dataKey="shap_value" name="SHAP Impact (Units)" radius={[0, 6, 6, 0]}>
                      {xai.local_contributions.map((entry, idx) => (
                        <Cell key={idx} fill={entry.shap_value >= 0 ? '#10b981' : '#f43f5e'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
