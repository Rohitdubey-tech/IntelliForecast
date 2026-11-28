import React, { useEffect, useState } from 'react';
import { Award, Cpu, Play } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { modelsAPI } from '../services/api';

export default function ModelTrainingPage() {
  const [perf, setPerf] = useState(null);
  const [registry, setRegistry] = useState([]);
  const [tune, setTune] = useState(true);
  const [training, setTraining] = useState(false);

  const loadData = async () => {
    const [pRes, lRes] = await Promise.all([modelsAPI.performance(), modelsAPI.list()]);
    setPerf(pRes.data);
    setRegistry(lRes.data.versions || []);
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const handleTrain = async () => {
    setTraining(true);
    try {
      const res = await modelsAPI.train(tune);
      setPerf({ trained: true, ...res.data });
      const lRes = await modelsAPI.list();
      setRegistry(lRes.data.versions || []);
    } finally {
      setTraining(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Chronological ML Training & Model Benchmarking</h2>
          <p className="text-xs text-slate-400 mt-1">
            Trains Linear Regression, Random Forest, XGBoost, LightGBM, and ARIMA with walk-forward validation and MLflow tracking.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={tune}
              onChange={(e) => setTune(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900"
            />
            Hyperparameter Tuning
          </label>
          <button
            onClick={handleTrain}
            disabled={training}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            {training ? 'Training 5 Models...' : 'Train & Compare Models'}
          </button>
        </div>
      </div>

      {perf?.trained && (
        <>
          {/* Selection Banner */}
          <div className="bg-gradient-to-r from-indigo-950/80 to-emerald-950/50 border border-indigo-500/30 rounded-2xl p-5 flex items-start gap-4">
            <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-300 shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">Selected Production Model: {perf.best_model_name}</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-mono">
                  v{perf.version}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{perf.selection_explanation}</p>
              {perf.split_info && (
                <p className="text-[11px] text-slate-400 mt-2">
                  Chronological Split — Train: {perf.split_info.train_rows} rows (to {perf.split_info.train_end_date}) | Val: {perf.split_info.val_rows} rows (to {perf.split_info.val_end_date}) | Test: {perf.split_info.test_rows} rows (to {perf.split_info.test_end_date})
                </p>
              )}
            </div>
          </div>

          {/* Comparison Table & Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-[#0b1120] border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <h3 className="text-sm font-semibold text-white mb-4">Model Evaluation Leaderboard</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3">Model</th>
                    <th className="py-2.5 pr-3 text-right">MAE</th>
                    <th className="py-2.5 pr-3 text-right">RMSE</th>
                    <th className="py-2.5 pr-3 text-right">MAPE</th>
                    <th className="py-2.5 pr-3 text-right">WAPE</th>
                    <th className="py-2.5 pr-3 text-right">R²</th>
                    <th className="py-2.5 text-right">WF-RMSE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {perf.comparison.map((m) => {
                    const isBest = m.model_key === perf.best_model_key;
                    return (
                      <tr key={m.model_key} className={isBest ? 'bg-emerald-500/10' : 'hover:bg-slate-900/50'}>
                        <td className="py-2.5 pr-3 font-medium text-white flex items-center gap-2">
                          <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                          {m.model_name}
                          {isBest && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                              BEST
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-300">{m.mae}</td>
                        <td className="py-2.5 pr-3 text-right font-mono text-white font-semibold">{m.rmse}</td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-300">{m.mape}%</td>
                        <td className="py-2.5 pr-3 text-right font-mono text-cyan-300">{m.wape}%</td>
                        <td className="py-2.5 pr-3 text-right font-mono text-emerald-300">{m.r2}</td>
                        <td className="py-2.5 text-right font-mono text-slate-400">{m.wf_rmse}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Test RMSE Comparison</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perf.comparison} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="model_name" stroke="#94a3b8" tick={{ fontSize: 10 }} width={120} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 12 }} />
                    <Bar dataKey="rmse" name="Test RMSE" fill="#6366f1" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Version Registry */}
          {registry.length > 0 && (
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <h3 className="text-sm font-semibold text-white mb-3">Model Version Registry (Joblib + MLflow)</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-4">Version</th>
                    <th className="py-2 pr-4">Best Model</th>
                    <th className="py-2 pr-4 text-right">RMSE</th>
                    <th className="py-2 pr-4 text-right">WAPE</th>
                    <th className="py-2 pr-4 text-right">R²</th>
                    <th className="py-2">Trained At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {registry.slice(0, 6).map((v) => (
                    <tr key={v.version}>
                      <td className="py-2 pr-4 font-mono text-indigo-300">v{v.version}</td>
                      <td className="py-2 pr-4 text-white">{v.best_model_name}</td>
                      <td className="py-2 pr-4 text-right text-slate-300">{v.rmse}</td>
                      <td className="py-2 pr-4 text-right text-cyan-300">{v.wape}%</td>
                      <td className="py-2 pr-4 text-right text-emerald-300">{v.r2}</td>
                      <td className="py-2 text-slate-400">{new Date(v.trained_at).toLocaleString()}</td>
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
