import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import ExecutiveDashboardPage from './pages/ExecutiveDashboardPage';
import DataManagementPage from './pages/DataManagementPage';
import ExploratoryAnalyticsPage from './pages/ExploratoryAnalyticsPage';
import ModelTrainingPage from './pages/ModelTrainingPage';
import DemandForecastingPage from './pages/DemandForecastingPage';
import InventoryOptimizationPage from './pages/InventoryOptimizationPage';
import ScenarioAnalysisPage from './pages/ScenarioAnalysisPage';
import ExplainabilityPage from './pages/ExplainabilityPage';
import ReportsSettingsPage from './pages/ReportsSettingsPage';
import { authAPI } from './services/api';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('if_token');
    if (!token) {
      setChecking(false);
      return;
    }
    authAPI
      .me()
      .then((res) => setUser(res.data))
      .catch(() => localStorage.removeItem('if_token'))
      .finally(() => setChecking(false));
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('if_token');
    setUser(null);
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#060b16] flex items-center justify-center text-slate-400 text-sm">
        Loading IntelliForecast...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={setUser} />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<DashboardLayout user={user} onLogout={handleLogout} />}>
          <Route path="/" element={<ExecutiveDashboardPage />} />
          <Route path="/data" element={<DataManagementPage />} />
          <Route path="/eda" element={<ExploratoryAnalyticsPage />} />
          <Route path="/models" element={<ModelTrainingPage />} />
          <Route path="/forecast" element={<DemandForecastingPage />} />
          <Route path="/inventory" element={<InventoryOptimizationPage />} />
          <Route path="/scenarios" element={<ScenarioAnalysisPage />} />
          <Route path="/explainability" element={<ExplainabilityPage />} />
          <Route path="/reports" element={<ReportsSettingsPage user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
