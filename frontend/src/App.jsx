import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import { ToastProvider } from './components/ui';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { LogoMark } from './components/layout/Logo';
import { authAPI } from './services/api';

const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const ForecastingPage = lazy(() => import('./pages/ForecastingPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const SalesAnalyticsPage = lazy(() => import('./pages/SalesAnalyticsPage'));
const ModelPerformancePage = lazy(() => import('./pages/ModelPerformancePage'));
const ScenarioPlanningPage = lazy(() => import('./pages/ScenarioPlanningPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const DataSourcesPage = lazy(() => import('./pages/DataSourcesPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function Boot() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="flex items-center gap-2.5 text-sm text-ink-secondary">
        <LogoMark className="h-6 w-6" />
        Loading workspace…
      </div>
    </div>
  );
}

function PageFallback() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="skeleton h-7 w-48" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-24 rounded-lg" />
        ))}
      </div>
      <div className="skeleton h-72 rounded-lg" />
    </div>
  );
}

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

  if (checking) return <Boot />;

  return (
    <ToastProvider>
      {!user ? (
        <LoginPage onLoginSuccess={setUser} />
      ) : (
        <WorkspaceProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Suspense fallback={null}>
              <Routes>
                <Route element={<DashboardLayout user={user} onLogout={handleLogout} />}>
                  {[
                    ['/', OverviewPage],
                    ['/forecast', ForecastingPage],
                    ['/inventory', InventoryPage],
                    ['/sales', SalesAnalyticsPage],
                    ['/models', ModelPerformancePage],
                    ['/scenarios', ScenarioPlanningPage],
                    ['/reports', ReportsPage],
                    ['/data', DataSourcesPage],
                  ].map(([path, Page]) => (
                    <Route
                      key={path}
                      path={path}
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <Page />
                        </Suspense>
                      }
                    />
                  ))}
                  <Route
                    path="/settings"
                    element={
                      <Suspense fallback={<PageFallback />}>
                        <SettingsPage user={user} />
                      </Suspense>
                    }
                  />
                  {/* Legacy routes from the previous navigation */}
                  <Route path="/eda" element={<Navigate to="/sales" replace />} />
                  <Route path="/explainability" element={<Navigate to="/models?tab=attribution" replace />} />
                  <Route
                    path="*"
                    element={
                      <Suspense fallback={<PageFallback />}>
                        <NotFoundPage />
                      </Suspense>
                    }
                  />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </WorkspaceProvider>
      )}
    </ToastProvider>
  );
}
