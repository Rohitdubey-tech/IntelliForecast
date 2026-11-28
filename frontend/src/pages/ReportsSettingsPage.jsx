import React, { useEffect, useState } from 'react';
import { Bell, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { inventoryAPI, reportsAPI } from '../services/api';

export default function ReportsSettingsPage({ user }) {
  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    inventoryAPI
      .alerts()
      .then((res) => {
        setAlerts(res.data.alerts || []);
        setSummary(res.data.summary || null);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      {/* Export Reports */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Executive Reports & Supply Chain Exports</h2>
          <p className="text-xs text-slate-400 mt-1">
            Download comprehensive PDF executive summaries or CSV inventory optimization tables.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={reportsAPI.exportUrl('pdf')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
          >
            <FileText className="w-4 h-4" />
            Download PDF Report
          </a>
          <a
            href={reportsAPI.exportUrl('csv')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <Download className="w-3.5 h-3.5" />
            Download Inventory CSV
          </a>
        </div>
      </div>

      {/* Alert Notification Center */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-rose-400" />
            Inventory Alert Center ({alerts.length} Active)
          </h3>
          {summary && (
            <span className="text-xs text-slate-400">
              {summary.high_stockout_count} Stockout Warnings • {summary.high_overstock_count} Overstock Warnings
            </span>
          )}
        </div>
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No active stockout or overstock warnings.</p>
        ) : (
          <div className="space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold mr-2 ${
                      a.severity === 'HIGH' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {a.type.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-semibold text-white">{a.product_name}</span>
                  <p className="text-xs text-slate-300 mt-1">{a.message}</p>
                </div>
                {a.recommended_qty > 0 && (
                  <span className="text-xs font-semibold text-emerald-400 shrink-0">
                    Reorder {a.recommended_qty.toLocaleString()} u
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Account & Platform Settings */}
      <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-white mb-4">Workspace & Account Settings</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">Signed-in User</p>
            <p className="text-white font-semibold mt-1">{user?.full_name || 'Analyst'}</p>
            <p className="text-slate-400 mt-0.5">{user?.email}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">MLflow Experiment</p>
            <p className="text-cyan-300 font-mono mt-1">intelliforecast-demand</p>
            <p className="text-slate-400 mt-0.5">Chronological walk-forward CV enabled</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">API Documentation</p>
            <a
              href="/docs"
              target="_blank"
              rel="noreferrer"
              className="text-indigo-400 hover:underline font-medium mt-1 inline-block"
            >
              Open FastAPI Swagger (/docs) →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
