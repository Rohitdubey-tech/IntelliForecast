import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { dataAPI, inventoryAPI } from '../services/api';
import { useLocalStorage } from '../lib/useApi';

const WorkspaceContext = createContext(null);

export const PERIOD_OPTIONS = [
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
  { value: 180, label: 'Last 6 months' },
  { value: 365, label: 'Last 12 months' },
];

const DEFAULT_PREFS = { defaultPeriod: 30, defaultHorizon: 30, compactTables: false };

export function WorkspaceProvider({ children }) {
  const [prefs, setPrefs] = useLocalStorage('if_prefs', DEFAULT_PREFS);
  const [periodDays, setPeriodDays] = useState(() => prefs.defaultPeriod || 30);
  const [dataset, setDataset] = useState({ summary: null, loading: true, error: null });
  const [alerts, setAlerts] = useState({ items: [], loading: true });
  // Bumped whenever the active dataset or model changes so dependent views refetch.
  const [revision, setRevision] = useState(0);

  const loadDataset = useCallback(async () => {
    setDataset((d) => ({ ...d, loading: true, error: null }));
    try {
      const res = await dataAPI.getSummary();
      setDataset({ summary: res.data, loading: false, error: null });
    } catch (err) {
      setDataset({ summary: null, loading: false, error: err });
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      const res = await inventoryAPI.alerts();
      setAlerts({ items: res.data.alerts || [], loading: false });
    } catch {
      setAlerts({ items: [], loading: false });
    }
  }, []);

  useEffect(() => {
    loadDataset();
    loadAlerts();
  }, [loadDataset, loadAlerts, revision]);

  const invalidate = useCallback(() => setRevision((r) => r + 1), []);

  const value = useMemo(() => {
    const filters = dataset.summary?.filters || { products: [], stores: [], categories: [] };
    return {
      prefs: { ...DEFAULT_PREFS, ...prefs },
      setPrefs: (patch) => setPrefs((p) => ({ ...DEFAULT_PREFS, ...p, ...patch })),
      periodDays,
      setPeriodDays,
      periodLabel: PERIOD_OPTIONS.find((o) => o.value === periodDays)?.label || `Last ${periodDays} days`,
      dataset: dataset.summary,
      datasetLoading: dataset.loading,
      datasetError: dataset.error,
      filters,
      productName: (id) => filters.products.find((p) => p.product_id === id)?.product_name || id,
      alerts: alerts.items,
      alertsLoading: alerts.loading,
      revision,
      invalidate,
    };
  }, [prefs, setPrefs, periodDays, dataset, alerts, revision, invalidate]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export const useWorkspace = () => useContext(WorkspaceContext);
